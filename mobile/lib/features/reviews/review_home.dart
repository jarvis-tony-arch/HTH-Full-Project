import 'dart:async';
import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:provider/provider.dart';

import '../../design/glass.dart';
import '../../design/haptics.dart';
import '../../design/tokens.dart';
import '../home/home_shell.dart';
import '../account/account_screen.dart';
import '../account/account_store.dart';
import '../account/free_checks.dart';
import '../intro/first_run.dart';
import 'history_store.dart';
import 'link_parser.dart';
import 'result_screen.dart';
import 'rtheme.dart';
import 'settings_sheet.dart';
import 'share_listener.dart';
import 'watch_store.dart';
import 'watch_ui.dart';

/// "Check" tab: hero, paste-a-link panel, how-to strip, recent checks, demos.
class ReviewHome extends StatefulWidget {
  const ReviewHome({super.key});
  @override
  State<ReviewHome> createState() => _ReviewHomeState();
}

class _ReviewHomeState extends State<ReviewHome> {
  final _link = TextEditingController();

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) => takePendingShare());
  }

  @override
  void dispose() {
    _link.dispose();
    super.dispose();
  }

  Future<void> _paste() async {
    final d = await Clipboard.getData(Clipboard.kTextPlain);
    if (d?.text != null) setState(() => _link.text = d!.text!.trim());
  }

  void _check() {
    final text = _link.text.trim();
    if (extractUrl(text) == null) {
      ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Paste a product link from Amazon, Flipkart, Myntra or AJIO')));
      return;
    }
    FocusScope.of(context).unfocus();
    openAnalyser(text);
    _link.clear();
  }

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    final history = context.watch<HistoryStore>().items;
    final demo = context.watch<DemoSettings>().on;
    var i = 1;
    return ListView(
      padding: const EdgeInsets.fromLTRB(T.gutter, T.s3, T.gutter, T.navClearance),
      children: [
        const SizedBox(height: T.s2),
        Reveal(
          index: i++,
          child: Text('Know before\nyou buy.', style: t.displaySmall?.copyWith(fontSize: T.heroSize(context))),
        ),
        const SizedBox(height: T.s2),
        Reveal(
          index: i++,
          child: Text('Share a product from Amazon, Flipkart, Myntra or AJIO. HTH reads the reviews and gives you a clear verdict.',
              style: t.bodyLarge),
        ),
        const SizedBox(height: T.s4),
        Reveal.fromRight(
          index: i++,
          child: GlassCard(
            blur: true,
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              const Text('PASTE A PRODUCT LINK',
                  style: TextStyle(color: T.label, fontSize: 12, fontWeight: FontWeight.w700, letterSpacing: 1.4)),
              const SizedBox(height: 12),
              TextField(
                controller: _link,
                keyboardType: TextInputType.url,
                textInputAction: TextInputAction.go,
                onSubmitted: (_) => _check(),
                style: const TextStyle(color: T.cream50, fontSize: 15),
                decoration: const InputDecoration(
                  hintText: 'https://www.amazon.in/…',
                  prefixIcon: Icon(Icons.link_rounded),
                ),
              ),
              const SizedBox(height: T.s2),
              Row(children: [
                PillButton('Check reviews', icon: Icons.arrow_forward_rounded, onPressed: _check),
                const SizedBox(width: 4),
                TextButton(onPressed: _paste, child: const Text('Paste link')),
              ]),
              const FreeChecksNote(),
            ]),
          ),
        ),
        const SizedBox(height: T.s4),
        Reveal(index: i++, child: const _HowTo()),
        if (FirstRun.enabled && history.isEmpty) ...[
          const SizedBox(height: T.s3),
          Reveal(index: i++, child: const FirstCheckGuide()),
        ],
        if ((context.watch<WatchStore?>()?.items ?? const []).isNotEmpty) ...[
          const SizedBox(height: T.s4 + 4),
          Reveal(index: i++, child: const WatchingSection()),
        ],
        if (history.isNotEmpty) ...[
          const SizedBox(height: T.s4 + 4),
          Reveal(
            index: i++,
            child: SectionTitle('Recent checks',
                trailing: TextButton(onPressed: () => HomeShell.tab.value = 1, child: const Text('See all'))),
          ),
          for (final h in history.take(3)) Reveal.fromRight(index: i++, child: HistoryTile(h)),
        ],
        if (demo) ...[
          const SizedBox(height: T.s3),
          Reveal(index: i++, child: const _DemoProducts()),
        ],
      ],
    );
  }
}

/// Not signed in: how many free checks are left, and a way to sign in.
class FreeChecksNote extends StatelessWidget {
  const FreeChecksNote({super.key});

  @override
  Widget build(BuildContext context) {
    if (context.watch<AccountStore>().signedIn) return const SizedBox.shrink();
    final left = context.watch<FreeChecks>().left;
    final text = left > 0
        ? '$left of ${FreeChecks.limit} free checks left. Sign in for unlimited checks.'
        : "You've used your free checks. Sign in to keep checking.";
    return Padding(
      padding: const EdgeInsets.only(top: 10),
      child: Semantics(
        button: true,
        child: InkWell(
          borderRadius: BorderRadius.circular(T.rSmall),
          onTap: () => Navigator.of(context).push(reviewRoute(const AccountScreen())),
          child: Padding(
            padding: const EdgeInsets.symmetric(vertical: 6),
            child: Row(children: [
              Icon(left > 0 ? Icons.info_outline_rounded : Icons.lock_outline_rounded, size: 16, color: left > 0 ? T.label : T.coral400),
              const SizedBox(width: 8),
              Expanded(
                child: Text(text,
                    style: TextStyle(color: left > 0 ? T.label : T.cream50, fontSize: 13, height: 1.35)),
              ),
            ]),
          ),
        ),
      ),
    );
  }
}

/// "History" tab: every saved check, swipe to delete.
class HistoryTab extends StatelessWidget {
  const HistoryTab({super.key});
  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    final history = context.watch<HistoryStore>().items;
    var i = 0;
    return ListView(
      padding: const EdgeInsets.fromLTRB(T.gutter, T.s3, T.gutter, T.navClearance),
      children: [
        Reveal(index: i++, child: Text('History', style: t.headlineLarge)),
        const SizedBox(height: T.s1),
        Reveal(
          index: i++,
          child: Text(
              context.watch<AccountStore>().signedIn
                  ? 'Products you checked, saved to your account. Swipe left to remove.'
                  : 'Products you checked, saved on this phone. Swipe left to remove.',
              style: t.bodyMedium),
        ),
        const SizedBox(height: T.s3),
        if (!context.watch<AccountStore>().signedIn)
          Reveal(
            index: i++,
            child: Padding(
              padding: const EdgeInsets.only(bottom: T.s2),
              child: GlassCard(
                tint: const Color(0x14FF6B57),
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Text('Keep your checks safe', style: t.titleMedium),
                  const SizedBox(height: 4),
                  Text('Sign in and every product you check is saved to your account, on any phone.', style: t.bodyMedium),
                  const SizedBox(height: T.s2),
                  PillButton('Sign in or create account',
                      icon: Icons.arrow_forward_rounded,
                      onPressed: () => Navigator.of(context).push(reviewRoute(const AccountScreen()))),
                ]),
              ),
            ),
          ),
        if (history.isEmpty)
          Reveal(
            index: i++,
            child: GlassCard(
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                const Center(child: GlassArt(Icons.inventory_2_rounded, size: 112)),
                const SizedBox(height: 16),
                Text('Nothing checked yet', style: t.titleMedium),
                const SizedBox(height: 4),
                Text('Share a product to HTH, or paste a link on the Check tab.', style: t.bodyMedium),
                const SizedBox(height: T.s2),
                PillButton.secondary('Check a product',
                    icon: Icons.arrow_forward_rounded, onPressed: () => HomeShell.tab.value = 0),
              ]),
            ),
          ),
        for (final h in history) Reveal.fromRight(index: i++, child: HistoryTile(h)),
      ],
    );
  }
}

String _day(DateTime d) {
  const m = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return '${d.day} ${m[d.month - 1]}';
}

/// A checked product: photo, title, verdict badge, reviews read and date.
class HistoryTile extends StatelessWidget {
  final SavedAnalysis h;
  const HistoryTile(this.h, {super.key});
  @override
  Widget build(BuildContext context) {
    final v = h.verdict;
    final n = h.result['reviews_analysed'];
    return Padding(
      padding: const EdgeInsets.only(bottom: 12),
      child: Dismissible(
        key: ValueKey(h.id),
        direction: DismissDirection.endToStart,
        background: Container(
          alignment: Alignment.centerRight,
          padding: const EdgeInsets.only(right: 24),
          decoration: BoxDecoration(color: T.coralSoft, borderRadius: BorderRadius.circular(T.rCard)),
          child: const Icon(Icons.delete_outline_rounded, color: T.coral400),
        ),
        onDismissed: (_) => context.read<HistoryStore>().remove(h.id),
        child: ProductTile(
          title: h.title,
          image: (h.product['image'] ?? '') as String,
          verdict: '${v['label'] ?? ''}',
          verdictColor: RC.verdict(v['color'] as String?),
          meta: [if (n != null) '$n reviews', 'Checked ${_day(h.savedAt)}'].join(' · '),
          demo: h.demo,
          onTap: () => Navigator.of(context).push(reviewRoute(ResultScreen(result: h.result, demo: h.demo))),
        ),
      ),
    );
  }
}

/// Glass row for a product (history, demos).
class ProductTile extends StatelessWidget {
  final String title, image, verdict, meta;
  final Color verdictColor;
  final bool demo;
  final VoidCallback onTap;
  const ProductTile({
    super.key,
    required this.title,
    required this.image,
    required this.verdict,
    required this.verdictColor,
    required this.meta,
    required this.onTap,
    this.demo = false,
  });

  @override
  Widget build(BuildContext context) {
    return GlassCard(
      onTap: onTap,
      padding: const EdgeInsets.all(14),
      child: Row(children: [
        ClipRRect(
          borderRadius: BorderRadius.circular(T.rSmall),
          child: Container(
            width: 60,
            height: 60,
            color: T.glass,
            child: image.isEmpty
                ? const Icon(Icons.shopping_bag_rounded, color: T.cream200)
                : Image.network(image, fit: BoxFit.cover, errorBuilder: (_, __, ___) => const SizedBox()),
          ),
        ),
        const SizedBox(width: 14),
        Expanded(
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text(title,
                maxLines: 2,
                overflow: TextOverflow.ellipsis,
                style: const TextStyle(color: T.cream50, fontWeight: FontWeight.w600, fontSize: 15, height: 1.3)),
            const SizedBox(height: 8),
            Wrap(spacing: 6, runSpacing: 6, crossAxisAlignment: WrapCrossAlignment.center, children: [
              if (verdict.isNotEmpty) GlassBadge(verdict, color: verdictColor),
              if (demo) const GlassBadge('Demo'),
              Text(meta, style: const TextStyle(color: T.label, fontSize: 13)),
            ]),
          ]),
        ),
        const SizedBox(width: 6),
        const Icon(Icons.chevron_right_rounded, color: T.label),
      ]),
    );
  }
}

/// How to use, as a feature strip whose active step cycles (static with
/// reduce-motion).
class _HowTo extends StatefulWidget {
  const _HowTo();
  @override
  State<_HowTo> createState() => _HowToState();
}

class _HowToState extends State<_HowTo> {
  int _step = 0;
  Timer? _timer;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _timer?.cancel();
    if (!reduceMotion(context)) {
      _timer = Timer.periodic(const Duration(milliseconds: 2200), (_) {
        if (mounted) setState(() => _step = (_step + 1) % 3);
      });
    }
  }

  @override
  void dispose() {
    _timer?.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      const SectionTitle('How it works'),
      FeatureStrip(active: _step, items: const [
        StripItem(Icons.storefront_rounded, 'Open a product', 'in Amazon, Flipkart,\nMyntra or AJIO'),
        StripItem(Icons.ios_share_rounded, 'Tap Share', 'on the product\npage'),
        StripItem(Icons.fact_check_rounded, 'Choose HTH', 'get a verdict\nfrom reviews'),
      ]),
    ]);
  }
}

/// Demo mode: real products collected earlier, analysed by the real analyser,
/// bundled in the app. Works without live shop pages or the server.
class _DemoProducts extends StatelessWidget {
  const _DemoProducts();

  Future<List<Map<String, dynamic>>> _load() async {
    final raw = await rootBundle.loadString('assets/demo/index.json');
    return ((jsonDecode(raw) as Map)['products'] as List).cast<Map>().map((e) => e.cast<String, dynamic>()).toList();
  }

  Future<void> _open(BuildContext context, Map<String, dynamic> p) async {
    final result = (jsonDecode(await rootBundle.loadString(p['file'] as String)) as Map).cast<String, dynamic>();
    if (!context.mounted) return;
    Navigator.of(context).push(reviewRoute(ResultScreen(result: result, demo: true)));
  }

  @override
  Widget build(BuildContext context) {
    return FutureBuilder<List<Map<String, dynamic>>>(
      future: _load(),
      builder: (context, snap) {
        final items = snap.data ?? const [];
        return Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          const SectionTitle('Demo products'),
          Padding(
            padding: const EdgeInsets.only(left: 4, bottom: 12),
            child: Text("Real reviews collected earlier. Results don't change with the live shops.",
                style: Theme.of(context).textTheme.bodySmall),
          ),
          for (final p in items)
            Padding(
              padding: const EdgeInsets.only(bottom: 12),
              child: ProductTile(
                title: '${p['title']}',
                image: '${p['image'] ?? ''}',
                verdict: '${p['verdict']}',
                verdictColor: RC.verdict(p['color'] as String?),
                meta: '${p['note']}',
                demo: true,
                onTap: () => _open(context, p),
              ),
            ),
        ]);
      },
    );
  }
}
