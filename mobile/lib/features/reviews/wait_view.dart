import 'dart:async';
import 'dart:math' as math;

import 'package:flutter/material.dart';

import '../../design/logo.dart';
import '../../design/tokens.dart';
import 'analysis_job.dart';
import 'link_parser.dart';
import 'models.dart';
import 'rtheme.dart';

/// Where a check is, in plain words, and how far along (0..1).
class WaitInfo {
  final double progress;
  final String status;
  const WaitInfo(this.progress, this.status);
}

/// Reading the shared shop's reviews is most of the work; the rest is
/// finding the product elsewhere and the analysis itself.
const _readTarget = 90; // reviews at which reading counts as "most of the way"

WaitInfo describeWait(AnalysisJob job) {
  String shop(String p) => Platform.byName(p)?.label ?? p;
  switch (job.stage) {
    case JobStage.link:
      return const WaitInfo(0.04, 'Opening the product…');
    case JobStage.analysing:
      return const WaitInfo(0.86, "Checking what buyers say and if it's genuine…");
    case JobStage.done:
      return const WaitInfo(1, 'Done');
    case JobStage.failed:
      return const WaitInfo(0, '');
    case JobStage.reading:
      final reading = job.sources.where((s) => s.state == SourceState.reading || s.state == SourceState.waiting).toList();
      if (reading.isNotEmpty) {
        final s = reading.first;
        final n = s.reviews.length;
        return WaitInfo(0.06 + 0.54 * math.min(job.total / _readTarget, 1),
            'Reading ${shop(s.platform)} · $n review${n == 1 ? '' : 's'} so far');
      }
      final searching = job.shopSearch.entries.where((e) => e.value == ShopSearch.searching).map((e) => shop(e.key)).toList();
      if (searching.isNotEmpty) return WaitInfo(0.64, 'Looking for it on ${searching.first}…');
      return const WaitInfo(0.7, 'Comparing with other shops…');
  }
}

/// Real review snippets to show while waiting: the newest readable ones.
List<Review> waitSnippets(AnalysisJob job, {int max = 12}) {
  final all = [for (final s in job.sources) ...s.reviews];
  final good = all.where((r) {
    final n = r.text.trim().length;
    return n >= 25 && n <= 160 && r.sample != 'critical';
  }).toList();
  return good.length <= max ? good : good.sublist(good.length - max);
}

/// The centre of the waiting screen: the product inside a ring that fills as
/// the check goes on. (Room is left around it for the shop orbit.)
class WaitRing extends StatelessWidget {
  final double progress;
  final String image;
  final double size;
  const WaitRing({super.key, required this.progress, required this.image, this.size = 208});

  @override
  Widget build(BuildContext context) {
    final inner = size * 0.6;
    return Semantics(
      label: 'Checking reviews, ${(progress * 100).round()} percent done',
      child: SizedBox.square(
        dimension: size,
        child: Stack(alignment: Alignment.center, children: [
          IgnorePointer(
            child: Container(
              width: size * 1.15,
              height: size * 1.15,
              decoration: const BoxDecoration(
                shape: BoxShape.circle,
                gradient: RadialGradient(colors: [Color(0x33FF6B57), Color(0x00FF6B57)]),
              ),
            ),
          ),
          RepaintBoundary(
            child: TweenAnimationBuilder<double>(
              tween: Tween(end: progress),
              duration: T.reduceMotion(context) ? Duration.zero : const Duration(milliseconds: 900),
              curve: T.enter,
              builder: (_, v, __) => CustomPaint(size: Size.square(size), painter: _RingPainter(v)),
            ),
          ),
          Container(
            width: inner,
            height: inner,
            decoration: BoxDecoration(
              shape: BoxShape.circle,
              color: Colors.white,
              border: Border.all(color: T.glassBorder, width: 2),
              boxShadow: const [BoxShadow(color: Color(0x40050A1E), blurRadius: 24, offset: Offset(0, 10))],
            ),
            clipBehavior: Clip.antiAlias,
            child: image.isEmpty
                ? const ColoredBox(color: T.navy700, child: Center(child: LogoMark(size: 56)))
                : Padding(
                    padding: const EdgeInsets.all(10),
                    child: Image.network(image, fit: BoxFit.contain,
                        errorBuilder: (_, __, ___) => const Center(child: LogoMark(size: 56))),
                  ),
          ),
        ]),
      ),
    );
  }
}

class _RingPainter extends CustomPainter {
  final double v;
  _RingPainter(this.v);
  @override
  void paint(Canvas canvas, Size size) {
    const stroke = 6.0;
    final rect = (Offset.zero & size).deflate(stroke / 2 + 1);
    canvas.drawArc(rect, 0, math.pi * 2, false,
        Paint()
          ..style = PaintingStyle.stroke
          ..strokeWidth = stroke
          ..color = T.glassBorder);
    if (v <= 0) return;
    final sweep = math.pi * 2 * v.clamp(0.0, 1.0);
    canvas.drawArc(
      rect,
      -math.pi / 2,
      sweep,
      false,
      Paint()
        ..style = PaintingStyle.stroke
        ..strokeWidth = stroke
        ..strokeCap = StrokeCap.round
        ..shader = SweepGradient(
          endAngle: math.max(sweep, 0.01),
          colors: const [Color(0x80FF6B57), T.coral500],
          transform: const GradientRotation(-math.pi / 2),
        ).createShader(rect),
    );
  }

  @override
  bool shouldRepaint(_RingPainter old) => old.v != v;
}

/// One real review at a time, fading to the next every few seconds.
class SnippetTicker extends StatefulWidget {
  final List<Review> snippets;
  const SnippetTicker({super.key, required this.snippets});
  @override
  State<SnippetTicker> createState() => _SnippetTickerState();
}

class _SnippetTickerState extends State<SnippetTicker> {
  Timer? _timer;
  int _i = 0;

  @override
  void initState() {
    super.initState();
    _timer = Timer.periodic(const Duration(milliseconds: 3200), (_) {
      if (mounted && widget.snippets.length > 1) setState(() => _i++);
    });
  }

  @override
  void dispose() {
    _timer?.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final list = widget.snippets;
    if (list.isEmpty) return const SizedBox(height: 64);
    // Newest first: show the latest reviews as they arrive.
    final r = list[list.length - 1 - (_i % list.length)];
    final stars = r.rating > 0 ? '${r.rating.round()}★ · ' : '';
    return SizedBox(
      height: 64,
      child: AnimatedSwitcher(
        duration: T.reduceMotion(context) ? Duration.zero : const Duration(milliseconds: 500),
        switchInCurve: T.enter,
        transitionBuilder: (c, a) => FadeTransition(
          opacity: a,
          child: SlideTransition(position: Tween(begin: const Offset(0, 0.15), end: Offset.zero).animate(a), child: c),
        ),
        child: Column(
          key: ValueKey('${r.platform}${r.text}'),
          children: [
            Text('“${r.text.trim()}”',
                maxLines: 2,
                overflow: TextOverflow.ellipsis,
                textAlign: TextAlign.center,
                style: const TextStyle(color: T.cream200, fontSize: 14, height: 1.35, fontStyle: FontStyle.italic)),
            const SizedBox(height: 4),
            Text('$stars${Platform.byName(r.platform)?.label ?? r.platform}',
                style: const TextStyle(color: T.label, fontSize: 12, fontWeight: FontWeight.w600)),
          ],
        ),
      ),
    );
  }
}

/// Big live count of reviews read so far.
class ReviewCount extends StatelessWidget {
  final int total;
  const ReviewCount({super.key, required this.total});
  @override
  Widget build(BuildContext context) {
    return Semantics(
      label: '$total reviews read',
      excludeSemantics: true,
      child: Column(children: [
        TweenAnimationBuilder<double>(
          tween: Tween(end: total.toDouble()),
          duration: T.reduceMotion(context) ? Duration.zero : const Duration(milliseconds: 600),
          builder: (_, v, __) => Text('${v.round()}',
              style: const TextStyle(
                color: T.cream50,
                fontSize: 46,
                fontWeight: FontWeight.w700,
                height: 1,
                letterSpacing: -1.4,
                fontFeatures: [FontFeature.tabularFigures()],
              )),
        ),
        const SizedBox(height: 4),
        Text(total == 1 ? 'review read' : 'reviews read', style: TextStyle(color: RC.of(context).muted, fontSize: 13)),
      ]),
    );
  }
}
