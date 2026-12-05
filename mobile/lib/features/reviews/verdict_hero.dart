import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../../design/glass.dart';
import '../../design/tokens.dart';
import 'price_card.dart' show rupees;
import 'rtheme.dart';

/// The waiting screen's ring flies into the result's score ring.
const verdictRingHeroTag = 'hth-verdict-ring';

/// The top of a result: a score ring that fills in the verdict's colour while
/// the number counts up, a soft glow of that colour behind it, the verdict in
/// large type, and one light haptic tap when the ring lands.
class VerdictHero extends StatefulWidget {
  final Map<String, dynamic> result;
  final bool demo;
  const VerdictHero({super.key, required this.result, this.demo = false});

  @override
  State<VerdictHero> createState() => _VerdictHeroState();
}

class _VerdictHeroState extends State<VerdictHero>
    with SingleTickerProviderStateMixin {
  // A short pause first (the screen arrives), then the ring fills. The pause
  // is part of the animation, so nothing is left running if you leave early.
  late final AnimationController _c = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 1380),
  );
  late final Animation<double> _fill = CurvedAnimation(
    parent: _c,
    curve: const Interval(0.2, 1, curve: T.enter),
  );
  bool _started = false;

  Map get _v => (widget.result['verdict'] as Map?) ?? const {};
  int? get _score => (_v['score'] as num?)?.round();

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_started) return;
    _started = true;
    if (T.reduceMotion(context) || _score == null) {
      _c.value = 1;
      return;
    }
    _c.addStatusListener((s) {
      // The verdict "lands": one light tap, only when there is a verdict.
      if (s == AnimationStatus.completed) HapticFeedback.lightImpact();
    });
    _c.forward();
  }

  @override
  void dispose() {
    _c.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    final r = widget.result;
    final v = _v;
    final score = _score;
    final color = RC.verdict(v['color'] as String?);
    final conf = (r['confidence'] as Map?) ?? const {};
    final n = r['reviews_analysed'] ?? 0;
    final per = ((r['stats'] as Map?)?['per_platform'] as Map?) ?? const {};
    final shops = per.keys.map((k) => shopLabel('$k')).join(', ');
    final basis = conf['basis'] == 'ratings' || per.isEmpty
        ? '${conf['text'] ?? ''}'
        : 'Based on $n reviews from $shops. ${conf['text'] ?? ''}';
    return Semantics(
      container: true,
      label:
          'Verdict: ${v['label']}${score == null ? '' : ', score $score out of 100'}. ${v['sentence'] ?? ''}',
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const SizedBox(height: T.s1),
          if (widget.demo)
            const Padding(
              padding: EdgeInsets.only(bottom: 10),
              child: GlassBadge('Demo'),
            ),
          ExcludeSemantics(
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.center,
              children: [
                Hero(
                  tag: verdictRingHeroTag,
                  child: SizedBox(
                    width: 132,
                    height: 132,
                    child: Stack(
                      alignment: Alignment.center,
                      clipBehavior: Clip.none,
                      children: [
                        // Soft glow of the verdict colour.
                        IgnorePointer(
                          child: AnimatedBuilder(
                            animation: _fill,
                            builder: (_, __) => Opacity(
                              opacity: (0.3 + 0.7 * _fill.value).clamp(
                                0.0,
                                1.0,
                              ),
                              child: Container(
                                width: 230,
                                height: 230,
                                decoration: BoxDecoration(
                                  shape: BoxShape.circle,
                                  gradient: RadialGradient(
                                    colors: [
                                      color.withValues(alpha: 0.32),
                                      color.withValues(alpha: 0),
                                    ],
                                  ),
                                ),
                              ),
                            ),
                          ),
                        ),
                        RepaintBoundary(
                          child: AnimatedBuilder(
                            animation: _fill,
                            builder: (_, __) => CustomPaint(
                              size: const Size.square(132),
                              painter: ScoreRingPainter(
                                value: score == null
                                    ? 0
                                    : score / 100 * _fill.value,
                                color: color,
                              ),
                              child: SizedBox.square(
                                dimension: 132,
                                child: Center(
                                  child: score == null
                                      ? Text(
                                          '—',
                                          style: TextStyle(
                                            color: color,
                                            fontSize: 34,
                                            fontWeight: FontWeight.w700,
                                          ),
                                        )
                                      : Column(
                                          mainAxisSize: MainAxisSize.min,
                                          children: [
                                            Text(
                                              '${(score * _fill.value).round()}',
                                              style: const TextStyle(
                                                color: T.cream50,
                                                fontSize: 40,
                                                fontWeight: FontWeight.w700,
                                                height: 1,
                                                letterSpacing: -1.2,
                                                fontFeatures: [
                                                  FontFeature.tabularFigures(),
                                                ],
                                              ),
                                            ),
                                            const SizedBox(height: 2),
                                            const Text(
                                              'out of 100',
                                              style: TextStyle(
                                                color: T.label,
                                                fontSize: 11,
                                                fontWeight: FontWeight.w600,
                                              ),
                                            ),
                                          ],
                                        ),
                                ),
                              ),
                            ),
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
                const SizedBox(width: 20),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        'VERDICT',
                        style: TextStyle(
                          color: color,
                          fontSize: 12,
                          fontWeight: FontWeight.w800,
                          letterSpacing: 1.6,
                        ),
                      ),
                      const SizedBox(height: 6),
                      Text(
                        '${v['label'] ?? ''}',
                        style: t.displaySmall?.copyWith(
                          fontSize: (T.heroSize(context) * 0.78).clamp(
                            32.0,
                            44.0,
                          ),
                          height: 1.02,
                        ),
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: T.s2),
          ExcludeSemantics(
            child: Text(
              '${v['sentence'] ?? ''}',
              style: t.titleLarge?.copyWith(
                fontWeight: FontWeight.w500,
                height: 1.4,
                color: T.cream50,
              ),
            ),
          ),
          const SizedBox(height: 10),
          Text(basis, style: t.bodyMedium),
        ],
      ),
    );
  }
}

/// The ring: a faint track and an arc in the verdict colour, brighter at its
/// head, with a small dot where it ends.
class ScoreRingPainter extends CustomPainter {
  final double value; // 0..1
  final Color color;
  ScoreRingPainter({required this.value, required this.color});

  @override
  void paint(Canvas canvas, Size size) {
    const stroke = 10.0;
    final rect = Offset.zero & size;
    final arcRect = rect.deflate(stroke / 2 + 2);
    canvas.drawArc(
      arcRect,
      0,
      math.pi * 2,
      false,
      Paint()
        ..style = PaintingStyle.stroke
        ..strokeWidth = stroke
        ..color = T.glassBorder,
    );
    if (value <= 0) return;
    final sweep = math.pi * 2 * value.clamp(0.0, 1.0);
    final paint = Paint()
      ..style = PaintingStyle.stroke
      ..strokeWidth = stroke
      ..strokeCap = StrokeCap.round
      ..shader = SweepGradient(
        startAngle: 0,
        endAngle: math.max(sweep, 0.01),
        colors: [color.withValues(alpha: 0.45), color],
        transform: const GradientRotation(-math.pi / 2),
      ).createShader(arcRect);
    canvas.drawArc(arcRect, -math.pi / 2, sweep, false, paint);
    final end = -math.pi / 2 + sweep;
    final head =
        arcRect.center +
        Offset(math.cos(end), math.sin(end)) * (arcRect.width / 2);
    canvas.drawCircle(head, 3, Paint()..color = T.cream50);
  }

  @override
  bool shouldRepaint(ScoreRingPainter old) =>
      old.value != value || old.color != color;
}

String shopLabel(String p) => switch (p) {
  'amazon' => 'Amazon',
  'flipkart' => 'Flipkart',
  'myntra' => 'Myntra',
  'ajio' => 'AJIO',
  'nykaa' => 'Nykaa',
  'croma' => 'Croma',
  'youtube' => 'YouTube',
  _ => p,
};

enum Tone { good, caution, bad, neutral }

class KeyPoint {
  final IconData icon;
  final Tone tone;
  final String text;
  final String kind; // one point per kind
  final int priority;
  const KeyPoint(this.icon, this.tone, this.text, this.kind, this.priority);
}

String _pct(num share) {
  final x = share * 100;
  return x > 0 && x < 1 ? '<1%' : '${x.round()}%';
}

/// The few things that matter most in a result, most important first: a
/// serious fault, the photo not matching, the price, the best-liked and the
/// most-criticised detail, the shop survey, size, trust. Only what the
/// result itself says; nothing new.
List<KeyPoint> keyPoints(Map<String, dynamic> r, {int max = 3}) {
  final out = <KeyPoint>[];
  Map m(String k) => (r[k] as Map?) ?? const {};
  final v = m('verdict');
  if (v['score'] == null) return const [];

  for (final p in ((r['problems'] as List?) ?? const []).whereType<Map>()) {
    final share = (p['share'] as num?) ?? 0;
    if (((p['count'] as num?) ?? 0) >= 3 && share >= 0.02) {
      final bad = p['severity'] == 'high';
      out.add(
        KeyPoint(
          Icons.error_outline_rounded,
          bad ? Tone.bad : Tone.caution,
          '${_pct(share)} of buyers report: ${'${p['label']}'.toLowerCase()}',
          'problem',
          bad ? 100 : 78,
        ),
      );
      break;
    }
  }

  final nas = m('not_as_shown');
  final nasShare = (nas['share'] as num?) ?? 0;
  if (v['basis'] != 'ratings' && nasShare >= 0.06) {
    out.add(
      KeyPoint(
        Icons.image_not_supported_rounded,
        nasShare >= 0.15 ? Tone.bad : Tone.caution,
        '${_pct(nasShare)} say it isn\'t like the photo',
        'photo',
        90,
      ),
    );
  }

  final price = m('price');
  if (price['advice'] == 'good_time') {
    out.add(
      KeyPoint(
        Icons.local_offer_rounded,
        Tone.good,
        '${price['headline']}',
        'price',
        74,
      ),
    );
  } else if (price['advice'] == 'wait') {
    out.add(
      KeyPoint(
        Icons.hourglass_bottom_rounded,
        Tone.caution,
        '${price['headline']}',
        'price',
        85,
      ),
    );
  }
  final elsewhere = price['elsewhere'] as Map?;
  if (elsewhere != null && elsewhere['saving'] != null) {
    out.add(
      KeyPoint(
        Icons.storefront_rounded,
        Tone.good,
        '${rupees(elsewhere['saving'] as num)} cheaper on ${elsewhere['label']}',
        'cheaper',
        72,
      ),
    );
  }

  // Details for this kind of product, else the broad aspects.
  final rows =
      <Map>[
            ...((r['details'] as List?) ?? const []).whereType<Map>(),
            if (((r['details'] as List?) ?? const []).isEmpty)
              ...m('aspects').values.whereType<Map>(),
          ]
          .where(
            (a) =>
                ((a['positive'] as num? ?? 0) + (a['negative'] as num? ?? 0)) >=
                    5 &&
                a['positive_share'] != null,
          )
          .toList();
  final weak = rows.where((a) => (a['positive_share'] as num) < 0.5).toList()
    ..sort(
      (a, b) =>
          (a['positive_share'] as num).compareTo(b['positive_share'] as num),
    );
  if (weak.isNotEmpty) {
    final a = weak.first;
    out.add(
      KeyPoint(
        Icons.thumb_down_alt_rounded,
        Tone.caution,
        'Complaints about ${'${a['label']}'.toLowerCase()} (${_pct(1 - (a['positive_share'] as num))} unhappy)',
        'weak',
        80,
      ),
    );
  }
  final strong =
      rows.where((a) => (a['positive_share'] as num) >= 0.75).toList()..sort(
        (a, b) => ((b['mentions'] as num?) ?? 0).compareTo(
          (a['mentions'] as num?) ?? 0,
        ),
      );
  if (strong.isNotEmpty) {
    final a = strong.first;
    out.add(
      KeyPoint(
        Icons.thumb_up_alt_rounded,
        Tone.good,
        'Buyers like the ${'${a['label']}'.toLowerCase()} (${_pct(a['positive_share'] as num)} happy)',
        'strong',
        70,
      ),
    );
  }

  for (final q in ((r['survey'] as List?) ?? const []).whereType<Map>()) {
    if (q['kind'] != 'quality' || q['counts'] != true) continue;
    double share(RegExp rx) => ((q['answers'] as List?) ?? const [])
        .whereType<Map>()
        .where((a) => rx.hasMatch('${a['text']}'))
        .fold(0.0, (s, a) => s + ((a['share'] as num?) ?? 0));
    final bad = share(RegExp(r'bad|poor', caseSensitive: false));
    final good = share(
      RegExp(r'^(excellent|very good|good)$', caseSensitive: false),
    );
    if (bad >= 0.15) {
      out.add(
        KeyPoint(
          Icons.fact_check_rounded,
          Tone.caution,
          '${_pct(bad)} of ${q['shop']} survey answers rate the quality bad',
          'survey',
          76,
        ),
      );
    } else if (good >= 0.6) {
      out.add(
        KeyPoint(
          Icons.fact_check_rounded,
          Tone.good,
          '${_pct(good)} of ${q['shop']} survey answers rate the quality good',
          'survey',
          68,
        ),
      );
    }
  }

  final size = m('size_advice');
  if (size['advice'] != null) {
    out.add(
      KeyPoint(
        Icons.straighten_rounded,
        Tone.neutral,
        '${size['advice']}',
        'size',
        60,
      ),
    );
  }

  final trust = m('trust');
  if (trust['level'] == 'low') {
    out.add(
      const KeyPoint(
        Icons.flag_rounded,
        Tone.bad,
        'Many reviews show warning signs',
        'trust',
        88,
      ),
    );
  } else if (((trust['suspicious_share'] as num?) ?? 0) >= 0.05) {
    out.add(
      KeyPoint(
        Icons.flag_rounded,
        Tone.caution,
        '${_pct(trust['suspicious_share'] as num)} of reviews show warning signs',
        'trust',
        66,
      ),
    );
  }

  final p = m('product');
  final rating = p['rating'] as num?, count = p['rating_count'] as num?;
  if (rating != null && count != null && count > 0) {
    out.add(
      KeyPoint(
        Icons.star_rounded,
        Tone.neutral,
        'Rated ${rating.toStringAsFixed(1)}★ by ${_grouped(count.round())} buyers',
        'stars',
        10,
      ),
    );
  }

  out.sort((a, b) => b.priority.compareTo(a.priority));
  final seen = <String>{};
  return [
    for (final k in out)
      if (seen.add(k.kind)) k,
  ].take(max).toList();
}

String _grouped(int n) => rupees(n).replaceFirst('₹', '');

Color toneColor(Tone t) => switch (t) {
  Tone.good => RC.good,
  Tone.caution => RC.caution,
  Tone.bad => RC.bad,
  Tone.neutral => T.cream200,
};

/// "3 things to know": the result in a glance, before the details.
class KeyPointsCard extends StatelessWidget {
  final List<KeyPoint> points;
  const KeyPointsCard({super.key, required this.points});

  @override
  Widget build(BuildContext context) {
    final words = ['', 'One thing', 'Two things', 'Three things'];
    return GlassCard(
      padding: const EdgeInsets.fromLTRB(18, 16, 18, 8),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          CardTitle(
            Icons.auto_awesome_rounded,
            '${words[points.length.clamp(0, 3)]} to know',
          ),
          const SizedBox(height: 12),
          for (final k in points)
            Padding(
              padding: const EdgeInsets.only(bottom: 12),
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Container(
                    width: 34,
                    height: 34,
                    decoration: BoxDecoration(
                      color: toneColor(k.tone).withValues(alpha: 0.14),
                      shape: BoxShape.circle,
                    ),
                    child: Icon(k.icon, size: 18, color: toneColor(k.tone)),
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Padding(
                      padding: const EdgeInsets.only(top: 7),
                      child: Text(
                        k.text,
                        style: const TextStyle(
                          color: T.cream50,
                          fontSize: 15,
                          height: 1.35,
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                    ),
                  ),
                ],
              ),
            ),
        ],
      ),
    );
  }
}
