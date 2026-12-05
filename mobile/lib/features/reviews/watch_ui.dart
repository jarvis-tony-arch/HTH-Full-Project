import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:workmanager/workmanager.dart';
import 'package:provider/provider.dart';

import '../../design/glass.dart';
import '../../design/haptics.dart';
import '../../design/tokens.dart';
import 'link_parser.dart';
import 'price_card.dart';
import 'share_listener.dart';
import 'watch_runner.dart';
import 'watch_store.dart';

/// Bell on the result screen: watch this product for price drops and new
/// complaints.
class WatchButton extends StatelessWidget {
  final Map<String, dynamic> result;
  const WatchButton({super.key, required this.result});

  @override
  Widget build(BuildContext context) {
    final store = context.watch<WatchStore?>();
    final item = WatchItem.fromResult(result);
    if (store == null || item == null) return const SizedBox.shrink();
    final on = store.watching(item.key);
    return IconButton(
      tooltip: on ? 'Stop watching' : 'Watch price and new complaints',
      icon: Icon(on ? Icons.notifications_active_rounded : Icons.notifications_none_rounded, color: on ? T.coral400 : null),
      onPressed: () => on ? _stop(context, store, item) : _start(context, store, item),
    );
  }

  Future<void> _start(BuildContext context, WatchStore store, WatchItem item) async {
    Haptic.confirm();
    final messenger = ScaffoldMessenger.of(context);
    final problem = await store.add(item);
    if (problem != null) {
      messenger.showSnackBar(SnackBar(content: Text(problem)));
      return;
    }
    final allowed = await WatchNotifier.askPermission();
    messenger.showSnackBar(SnackBar(
      duration: const Duration(seconds: 6),
      content: Text(allowed
          ? 'Watching. HTH checks this product about twice a day and tells you if the price drops or new complaints appear.'
          : "Watching. Notifications are off, so changes will show in the Watching list on the Check tab."),
    ));
  }

  Future<void> _stop(BuildContext context, WatchStore store, WatchItem item) async {
    Haptic.tap();
    await store.remove(item.key);
    if (context.mounted) {
      ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Stopped watching this product')));
    }
  }
}

String _when(DateTime? d) {
  if (d == null) return 'not checked yet';
  final ago = DateTime.now().difference(d);
  if (ago.inMinutes < 2) return 'checked just now';
  if (ago.inHours < 1) return 'checked ${ago.inMinutes} min ago';
  if (ago.inHours < 24) return 'checked ${ago.inHours} h ago';
  return 'checked ${ago.inDays} day${ago.inDays == 1 ? '' : 's'} ago';
}

/// "Watching" on the Check tab: watched products, their price now against
/// when watching started, and the last thing HTH noticed.
class WatchingSection extends StatefulWidget {
  const WatchingSection({super.key});
  @override
  State<WatchingSection> createState() => _WatchingSectionState();
}

class _WatchingSectionState extends State<WatchingSection> {
  bool _busy = false;

  Future<void> _checkNow(WatchStore store) async {
    Haptic.tap();
    setState(() => _busy = true);
    final n = await runWatchChecks(store: store, force: true);
    if (!mounted) return;
    setState(() => _busy = false);
    ScaffoldMessenger.of(context).showSnackBar(SnackBar(
      content: Text(n == 0 ? "Couldn't read the shop pages right now. HTH will try again later." : 'Checked $n product${n == 1 ? '' : 's'}'),
    ));
  }

  Future<void> _backgroundTest(BuildContext context) async {
    await Workmanager().registerOneOffTask('hth-watch-test', watchTask,
        initialDelay: const Duration(seconds: 15), constraints: Constraints(networkType: NetworkType.connected));
    if (context.mounted) {
      ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Background check in 15 s (debug). Close HTH now.')));
    }
  }

  @override
  Widget build(BuildContext context) {
    final store = context.watch<WatchStore?>();
    final items = store?.items ?? const <WatchItem>[];
    if (store == null || items.isEmpty) return const SizedBox.shrink();
    return Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      SectionTitle('Watching',
          trailing: TextButton.icon(
            onPressed: _busy ? null : () => _checkNow(store),
            // Debug builds only: run the real background job in 15 s, to test
            // it with HTH closed (Android won't run the periodic one early).
            onLongPress: kDebugMode ? () => _backgroundTest(context) : null,
            icon: _busy
                ? const SizedBox(width: 14, height: 14, child: CircularProgressIndicator(strokeWidth: 2))
                : const Icon(Icons.refresh_rounded, size: 18),
            label: Text(_busy ? 'Checking…' : 'Check now'),
          )),
      for (final w in items) WatchTile(w),
    ]);
  }
}

class WatchTile extends StatelessWidget {
  final WatchItem w;
  const WatchTile(this.w, {super.key});

  @override
  Widget build(BuildContext context) {
    final now = w.lastPrice, start = w.startPrice;
    final diff = now != null && start != null ? now - start : null;
    final priceLine = [
      if (now != null) '${rupees(now)} now',
      if (diff != null && diff.abs() >= 1) diff < 0 ? '${rupees(-diff)} less than when you started' : '${rupees(diff)} more than when you started',
      _when(w.lastChecked),
    ].join(' · ');
    return Padding(
      padding: const EdgeInsets.only(bottom: 12),
      child: Dismissible(
        key: ValueKey('watch-${w.key}'),
        direction: DismissDirection.endToStart,
        background: Container(
          alignment: Alignment.centerRight,
          padding: const EdgeInsets.only(right: 24),
          decoration: BoxDecoration(color: T.coralSoft, borderRadius: BorderRadius.circular(T.rCard)),
          child: const Icon(Icons.notifications_off_rounded, color: T.coral400),
        ),
        onDismissed: (_) => context.read<WatchStore>().remove(w.key),
        child: GlassCard(
          onTap: () => openAnalyser(w.url),
          padding: const EdgeInsets.all(14),
          child: Row(children: [
            ClipRRect(
              borderRadius: BorderRadius.circular(T.rSmall),
              child: Container(
                width: 52,
                height: 52,
                color: T.glass,
                child: w.image.isEmpty
                    ? const Icon(Icons.notifications_active_rounded, color: T.cream200)
                    : Image.network(w.image, fit: BoxFit.cover, errorBuilder: (_, __, ___) => const SizedBox()),
              ),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text(w.title,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(color: T.cream50, fontWeight: FontWeight.w600, fontSize: 15)),
                const SizedBox(height: 4),
                Text('${Platform.byName(w.platform)?.label ?? ''} · $priceLine',
                    style: const TextStyle(color: T.label, fontSize: 13)),
                if (w.lastNote.isNotEmpty) ...[
                  const SizedBox(height: 4),
                  Text(w.lastNote, style: const TextStyle(color: T.cream200, fontSize: 13, fontWeight: FontWeight.w600)),
                ],
              ]),
            ),
            const Icon(Icons.chevron_right_rounded, color: T.label),
          ]),
        ),
      ),
    );
  }
}
