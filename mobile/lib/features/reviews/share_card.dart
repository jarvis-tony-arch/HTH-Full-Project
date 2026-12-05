import 'dart:io';
import 'dart:typed_data';
import 'dart:ui' as ui;

import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:path_provider/path_provider.dart';
import 'package:share_plus/share_plus.dart';

import '../../design/logo.dart';
import '../../design/haptics.dart';
import '../../design/tokens.dart';
import 'link_parser.dart';
import 'rtheme.dart';

/// What the verdict image shows, taken only from the result itself (no new
/// claims), so the picture always matches the result screen.
class ShareCardData {
  final String title;
  final String shop;
  final num? price;
  final String image;
  final String label;
  final String color;
  final int? score;
  final String sentence;
  final List<String> reasons;
  final String? topProblem;
  final int reviews;
  final List<String> shops;
  final DateTime? checkedOn;
  final String url;

  const ShareCardData({
    required this.title,
    required this.shop,
    required this.price,
    required this.image,
    required this.label,
    required this.color,
    required this.score,
    required this.sentence,
    required this.reasons,
    required this.topProblem,
    required this.reviews,
    required this.shops,
    required this.checkedOn,
    required this.url,
  });

  factory ShareCardData.from(Map<String, dynamic> r) {
    final p = (r['product'] as Map?) ?? const {};
    final v = (r['verdict'] as Map?) ?? const {};
    final stats = (r['stats'] as Map?) ?? const {};
    final per = (stats['per_platform'] as Map?) ?? const {};
    final problems = ((r['problems'] as List?) ?? const []).whereType<Map>().toList();
    // Only a problem the verdict itself counted (3+ reviews) goes on the card.
    final top = problems.where((x) => ((x['count'] as num?) ?? 0) >= 3).firstOrNull;
    String? problem;
    if (top != null) {
      final pct = ((top['share'] as num? ?? 0) * 100);
      problem = '${pct > 0 && pct < 1 ? '<1' : pct.round()}% of buyers report: ${'${top['label']}'.toLowerCase()}';
    }
    // Reasons that are about trust flags or rating gaps read oddly out of
    // context; the first ones are the stars and the main likes/complaints.
    final reasons = [for (final x in ((v['reasons'] as List?) ?? const [])) '$x'].take(3).toList();
    return ShareCardData(
      title: '${p['title'] ?? ''}'.trim().isEmpty ? 'Product' : '${p['title']}'.trim(),
      shop: Platform.byName(p['platform'] as String?)?.label ?? '',
      price: p['price'] as num?,
      image: '${p['image'] ?? ''}',
      label: '${v['label'] ?? ''}',
      color: '${v['color'] ?? 'grey'}',
      score: (v['score'] as num?)?.round(),
      sentence: '${v['sentence'] ?? ''}',
      reasons: reasons,
      topProblem: problem,
      reviews: (r['reviews_analysed'] as num?)?.toInt() ?? 0,
      shops: [for (final k in per.keys) Platform.byName('$k')?.label ?? '$k'],
      checkedOn: DateTime.tryParse('${stats['collected_on'] ?? ''}'),
      url: '${p['url'] ?? ''}',
    );
  }

  /// The plain-text version, for apps that don't take images.
  String get text => [
        'HTH review check: $title',
        '$label${score == null ? '' : ' ($score/100)'}: $sentence',
        for (final x in reasons) '• $x',
        if (topProblem != null) '• $topProblem',
        if (url.isNotEmpty) url,
      ].join('\n');
}

const _months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
String _date(DateTime d) => '${d.day} ${_months[d.month - 1]} ${d.year}';

/// The verdict picture itself: fixed 360×450 (4:5, shown well in WhatsApp
/// and Instagram), drawn without blur so it captures cleanly.
class VerdictShareCard extends StatelessWidget {
  static const size = Size(360, 450);
  final ShareCardData d;
  const VerdictShareCard(this.d, {super.key});

  @override
  Widget build(BuildContext context) {
    final vc = RC.verdict(d.color);
    const ink = T.cream50, soft = T.cream200;
    return SizedBox.fromSize(
      size: size,
      child: DecoratedBox(
        decoration: const BoxDecoration(
          gradient: LinearGradient(
            begin: Alignment.topLeft,
            end: Alignment.bottomRight,
            colors: [T.slate, T.navy900, T.navy950],
            stops: [0, 0.45, 1],
          ),
        ),
        child: Padding(
          padding: const EdgeInsets.fromLTRB(22, 20, 22, 16),
          child: DefaultTextStyle(
            style: const TextStyle(color: soft, fontSize: 13, height: 1.35, decoration: TextDecoration.none),
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Row(children: [
                const LogoMark(size: 26),
                const SizedBox(width: 6),
                const Expanded(
                  child: Text('HTH review check',
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: TextStyle(color: ink, fontWeight: FontWeight.w800, fontSize: 13, letterSpacing: -0.2)),
                ),
                if (d.checkedOn != null) Text(_date(d.checkedOn!), style: const TextStyle(color: T.label, fontSize: 12)),
              ]),
              const SizedBox(height: 14),
              Row(children: [
                ClipRRect(
                  borderRadius: BorderRadius.circular(10),
                  child: Container(
                    width: 52,
                    height: 52,
                    color: Colors.white,
                    child: d.image.isEmpty
                        ? const Icon(Icons.shopping_bag_rounded, color: T.navy700)
                        : Image.network(d.image,
                            fit: BoxFit.contain,
                            errorBuilder: (_, __, ___) => const Icon(Icons.shopping_bag_rounded, color: T.navy700)),
                  ),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Text(d.title,
                        maxLines: 2,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(color: ink, fontWeight: FontWeight.w700, fontSize: 13)),
                    const SizedBox(height: 2),
                    Text([if (d.shop.isNotEmpty) d.shop, if (d.price != null) '₹${d.price!.round()}'].join(' · '),
                        style: const TextStyle(color: T.label, fontWeight: FontWeight.w600, fontSize: 12)),
                  ]),
                ),
              ]),
              const SizedBox(height: 16),
              Row(crossAxisAlignment: CrossAxisAlignment.center, children: [
                Container(width: 12, height: 12, decoration: BoxDecoration(color: vc, shape: BoxShape.circle)),
                const SizedBox(width: 8),
                Expanded(
                  child: Text(d.label,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: TextStyle(color: vc, fontWeight: FontWeight.w800, fontSize: 28, letterSpacing: -0.8, height: 1.1)),
                ),
                if (d.score != null)
                  Text.rich(TextSpan(children: [
                    TextSpan(text: '${d.score}', style: const TextStyle(color: ink, fontWeight: FontWeight.w800, fontSize: 24)),
                    const TextSpan(text: '/100', style: TextStyle(color: T.label, fontWeight: FontWeight.w700, fontSize: 12)),
                  ])),
              ]),
              const SizedBox(height: 6),
              Text(d.sentence, maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(color: ink, fontSize: 13)),
              const SizedBox(height: 12),
              for (final x in d.reasons)
                Padding(
                  padding: const EdgeInsets.only(bottom: 5),
                  child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    const Padding(padding: EdgeInsets.only(top: 2), child: Icon(Icons.check_rounded, size: 14, color: T.coral400)),
                    const SizedBox(width: 6),
                    Expanded(child: Text(x, maxLines: 2, overflow: TextOverflow.ellipsis)),
                  ]),
                ),
              if (d.topProblem != null)
                Padding(
                  padding: const EdgeInsets.only(top: 2),
                  child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    const Padding(padding: EdgeInsets.only(top: 2), child: Icon(Icons.error_outline_rounded, size: 14, color: T.bad)),
                    const SizedBox(width: 6),
                    Expanded(child: Text(d.topProblem!, maxLines: 2, overflow: TextOverflow.ellipsis)),
                  ]),
                ),
              const Spacer(),
              Container(height: 1, color: T.glassBorder),
              const SizedBox(height: 8),
              Row(children: [
                Expanded(
                  child: Text(
                    'Based on ${d.reviews} reviews${d.shops.isEmpty ? '' : ' from ${d.shops.join(', ')}'}',
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(color: T.label, fontSize: 11),
                  ),
                ),
                const Text('Checked with HTH', style: TextStyle(color: T.coral400, fontWeight: FontWeight.w800, fontSize: 11)),
              ]),
            ]),
          ),
        ),
      ),
    );
  }
}

/// Draws [key]'s widget into PNG bytes (3× gives a sharp 1080×1350 image).
Future<Uint8List> cardPng(GlobalKey key, {double pixelRatio = 3}) async {
  final boundary = key.currentContext!.findRenderObject()! as RenderRepaintBoundary;
  final image = await boundary.toImage(pixelRatio: pixelRatio);
  try {
    final bytes = await image.toByteData(format: ui.ImageByteFormat.png);
    return bytes!.buffer.asUint8List();
  } finally {
    image.dispose();
  }
}

Future<File> captureCard(GlobalKey key) async {
  final png = await cardPng(key);
  final dir = await getTemporaryDirectory();
  final f = File('${dir.path}/hth_verdict_${DateTime.now().millisecondsSinceEpoch}.png');
  await f.writeAsBytes(png, flush: true);
  return f;
}

/// Preview of the picture with "Share image" and "Share as text".
Future<void> showShareSheet(BuildContext context, Map<String, dynamic> result) async {
  final d = ShareCardData.from(result);
  // Load the product photo first so it's in the picture.
  if (d.image.isNotEmpty) {
    try {
      await precacheImage(NetworkImage(d.image), context).timeout(const Duration(seconds: 3));
    } catch (_) {}
  }
  if (!context.mounted) return;
  await showModalBottomSheet<void>(
    context: context,
    isScrollControlled: true,
    builder: (_) => ShareSheet(data: d),
  );
}

class ShareSheet extends StatefulWidget {
  final ShareCardData data;
  const ShareSheet({super.key, required this.data});
  @override
  State<ShareSheet> createState() => _ShareSheetState();
}

class _ShareSheetState extends State<ShareSheet> {
  final _key = GlobalKey();
  bool _busy = false;

  Future<void> _shareImage() async {
    Haptic.confirm();
    setState(() => _busy = true);
    try {
      final f = await captureCard(_key);
      final d = widget.data;
      await SharePlus.instance.share(ShareParams(
        files: [XFile(f.path, mimeType: 'image/png')],
        text: [d.title, if (d.url.isNotEmpty) d.url].join('\n'),
        subject: 'HTH verdict: ${d.label}',
      ));
    } catch (_) {
      if (mounted) {
        ScaffoldMessenger.of(context)
            .showSnackBar(const SnackBar(content: Text("Couldn't make the picture. Sharing as text instead.")));
      }
      await _shareText();
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _shareText() => SharePlus.instance.share(ShareParams(text: widget.data.text));

  @override
  Widget build(BuildContext context) {
    return SafeArea(
      child: Padding(
        padding: const EdgeInsets.fromLTRB(T.gutter, 4, T.gutter, T.s2),
        child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Text('Share this result', style: Theme.of(context).textTheme.titleLarge),
          const SizedBox(height: T.s2),
          Flexible(
            child: FittedBox(
              child: ClipRRect(
                borderRadius: BorderRadius.circular(T.rSmall),
                child: RepaintBoundary(key: _key, child: VerdictShareCard(widget.data)),
              ),
            ),
          ),
          const SizedBox(height: T.s2),
          FilledButton.icon(
            onPressed: _busy ? null : _shareImage,
            icon: _busy
                ? const SizedBox(width: 18, height: 18, child: CircularProgressIndicator(strokeWidth: 2))
                : const Icon(Icons.image_rounded),
            label: const Text('Share picture'),
            style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(50)),
          ),
          const SizedBox(height: 8),
          OutlinedButton.icon(
            onPressed: _busy ? null : _shareText,
            icon: const Icon(Icons.notes_rounded),
            label: const Text('Share as text'),
            style: OutlinedButton.styleFrom(minimumSize: const Size.fromHeight(50)),
          ),
        ]),
      ),
    );
  }
}
