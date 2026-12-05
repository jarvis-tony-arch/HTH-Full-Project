import 'dart:math' as math;

import 'package:flutter/material.dart';

import '../../design/tokens.dart';
import 'analysis_job.dart';
import 'link_parser.dart';
import 'models.dart';

/// Where each shop is in a check, for the orbit.
enum OrbitState { reading, searching, done, gone }

class OrbitShop {
  final String platform;
  final OrbitState state;
  final int reviews;
  final String note; // for done / gone: "88 reviews", "not sold there"
  const OrbitShop(
    this.platform,
    this.state, {
    this.reviews = 0,
    this.note = '',
  });

  String get label => Platform.byName(platform)?.label ?? platform;
}

/// Every shop taking part in a check, in a stable order: the shop the product
/// was shared from first, then the others as they were searched.
List<OrbitShop> orbitShops(AnalysisJob job) {
  final out = <OrbitShop>[];
  final seen = <String>{};
  for (final s in job.sources) {
    if (!seen.add(s.platform)) continue;
    final n = s.reviews.length;
    out.add(switch (s.state) {
      SourceState.reading || SourceState.waiting || SourceState.needsUser =>
        OrbitShop(s.platform, OrbitState.reading, reviews: n),
      SourceState.done => OrbitShop(
        s.platform,
        OrbitState.done,
        reviews: n,
        note: '$n review${n == 1 ? '' : 's'}',
      ),
      _ => OrbitShop(
        s.platform,
        OrbitState.gone,
        reviews: n,
        note: n > 0 ? '$n reviews' : "couldn't read",
      ),
    });
  }
  // Listings found on other shops are compared with the product once every
  // shop has been searched; until then a found shop is still in play.
  final compared = job.matches.isNotEmpty || job.matchSummary.isNotEmpty;
  for (final e in job.shopSearch.entries) {
    if (!seen.add(e.key)) continue;
    final mine = job.matches.where((m) => m.listing.platform == e.key);
    final same = mine.any((m) => m.confirmed);
    final asking = mine.any(
      (m) => m.decision == 'possible' && m.userSaysSame == null,
    );
    out.add(switch (e.value) {
      ShopSearch.searching => OrbitShop(e.key, OrbitState.searching),
      ShopSearch.found when !compared || asking => OrbitShop(
        e.key,
        OrbitState.searching,
      ),
      // The same product, on a shop whose reviews we can't read.
      ShopSearch.found when same => OrbitShop(
        e.key,
        OrbitState.done,
        note: 'same product',
      ),
      ShopSearch.found when job.matches.isEmpty => OrbitShop(
        e.key,
        OrbitState.gone,
        note: "couldn't compare",
      ),
      ShopSearch.found => OrbitShop(
        e.key,
        OrbitState.gone,
        note: 'not the same product',
      ),
      ShopSearch.notFound => OrbitShop(
        e.key,
        OrbitState.gone,
        note: 'not sold there',
      ),
      ShopSearch.failed => OrbitShop(
        e.key,
        OrbitState.gone,
        note: "couldn't check",
      ),
    });
  }
  return out;
}

/// A shop's round badge: its initial in its signature colour. (Not the
/// shops' logos: those have brand rules for apps.)
class ShopBadge extends StatelessWidget {
  final String platform;
  final double size;
  final bool glow;

  /// 0..1, applied to the colours themselves (no offscreen layer per frame).
  final double fade;
  const ShopBadge(
    this.platform, {
    super.key,
    this.size = 40,
    this.glow = false,
    this.fade = 1,
  });

  static (Color, Color, String) styleOf(String p) => switch (p) {
    'amazon' => (const Color(0xFF232F3E), const Color(0xFFFF9900), 'a'),
    'flipkart' => (const Color(0xFF2874F0), const Color(0xFFFFE500), 'F'),
    'myntra' => (const Color(0xFFFF3F6C), Colors.white, 'M'),
    'ajio' => (const Color(0xFF2C4152), const Color(0xFFE8D5B0), 'A'),
    'nykaa' => (const Color(0xFFFC2779), Colors.white, 'N'),
    'croma' => (const Color(0xFF12DAA8), const Color(0xFF0B1230), 'C'),
    'reliance' => (const Color(0xFFE42529), Colors.white, 'R'),
    _ => (T.navy700, T.cream50, p.isEmpty ? '?' : p[0].toUpperCase()),
  };

  @override
  Widget build(BuildContext context) {
    final (bg0, fg0, letter) = styleOf(platform);
    Color f(Color c) => fade >= 1 ? c : c.withValues(alpha: c.a * fade);
    final bg = f(bg0), fg = f(fg0);
    return Container(
      width: size,
      height: size,
      decoration: BoxDecoration(
        color: bg,
        shape: BoxShape.circle,
        border: Border.all(
          color: f(glow ? T.coral400 : const Color(0x40FFFFFF)),
          width: glow ? 2.5 : 1.5,
        ),
        boxShadow: [
          BoxShadow(
            color: f(const Color(0x59050A1E)),
            blurRadius: 10,
            offset: Offset(0, 4),
          ),
          if (glow)
            BoxShadow(
              color: T.coral500.withValues(alpha: 0.55 * fade),
              blurRadius: 16,
              spreadRadius: 1,
            ),
        ],
      ),
      alignment: Alignment.center,
      child: Text(
        letter,
        style: TextStyle(
          color: fg,
          fontSize: size * 0.5,
          fontWeight: FontWeight.w800,
          height: 1,
          letterSpacing: -0.5,
        ),
      ),
    );
  }
}

/// The shops circling the product while their reviews are read.
///
/// Badges move on a tilted ellipse; those at the back are smaller, dimmer and
/// pass behind the centre. The shop being read glows, moves closer and shows
/// its count. Finished shops leave the orbit (they appear in the row below);
/// shops without the product fade out. When reading ends ([collapse]), the
/// orbit folds into the centre. Only transforms and opacity change per frame.
class ShopOrbit extends StatefulWidget {
  final List<OrbitShop> shops;
  final Widget center;
  final bool collapse;
  final double width;
  const ShopOrbit({
    super.key,
    required this.shops,
    required this.center,
    this.collapse = false,
    this.width = 320,
  });

  @override
  State<ShopOrbit> createState() => _ShopOrbitState();
}

class _ShopOrbitState extends State<ShopOrbit> with TickerProviderStateMixin {
  late final AnimationController _spin = AnimationController(
    vsync: this,
    duration: const Duration(seconds: 7),
  );
  late final AnimationController _fold = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 700),
  );

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (T.reduceMotion(context)) {
      _spin.stop();
    } else if (!_spin.isAnimating) {
      _spin.repeat();
    }
  }

  @override
  void didUpdateWidget(ShopOrbit old) {
    super.didUpdateWidget(old);
    if (widget.collapse && !old.collapse) _fold.forward();
  }

  @override
  void dispose() {
    _spin.dispose();
    _fold.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final orbiting = widget.shops
        .where(
          (s) =>
              s.state == OrbitState.reading || s.state == OrbitState.searching,
        )
        .toList();
    final w = widget.width, h = w * 0.82;
    if (T.reduceMotion(context)) {
      return Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          widget.center,
          const SizedBox(height: 14),
          Wrap(
            spacing: 10,
            children: [
              for (final s in orbiting)
                ShopBadge(
                  s.platform,
                  size: 34,
                  glow: s.state == OrbitState.reading,
                ),
            ],
          ),
        ],
      );
    }
    return SizedBox(
      width: w,
      height: h,
      child: RepaintBoundary(
        child: AnimatedBuilder(
          animation: Listenable.merge([_spin, _fold]),
          builder: (context, _) {
            final fold = Curves.easeInCubic.transform(_fold.value);
            final placed =
                <({OrbitShop s, double depth, Offset at, double scale})>[];
            for (var i = 0; i < orbiting.length; i++) {
              final s = orbiting[i];
              final a =
                  _spin.value * math.pi * 2 + i * math.pi * 2 / orbiting.length;
              final reading = s.state == OrbitState.reading;
              final r = (reading ? 0.94 : 1.0) * (1 - fold);
              final rx = w * 0.42 * r, ry = h * 0.2 * r;
              // Tilted ellipse: a little rotation gives a 3D feel.
              const tilt = -0.18;
              final x = rx * math.cos(a), y = ry * math.sin(a);
              final p = Offset(
                x * math.cos(tilt) - y * math.sin(tilt),
                x * math.sin(tilt) + y * math.cos(tilt),
              );
              final depth = math.sin(a); // -1 back .. 1 front
              final scale =
                  (0.78 + 0.22 * (depth + 1) / 2) *
                  (reading ? 1.15 : 1) *
                  (1 - 0.5 * fold);
              placed.add((
                s: s,
                depth: depth,
                at: Offset(w / 2, h / 2 + h * 0.06) + p,
                scale: scale,
              ));
            }
            Widget badge(
              ({OrbitShop s, double depth, Offset at, double scale}) b,
            ) {
              final reading = b.s.state == OrbitState.reading;
              final opacity = ((0.55 + 0.45 * (b.depth + 1) / 2) * (1 - fold))
                  .clamp(0.0, 1.0);
              return Positioned(
                left: b.at.dx - 24,
                top: b.at.dy - 24,
                child: Transform.scale(
                  scale: b.scale,
                  child: SizedBox(
                    width: 48,
                    height: 48,
                    child: Stack(
                      clipBehavior: Clip.none,
                      alignment: Alignment.center,
                      children: [
                        ShopBadge(b.s.platform, glow: reading, fade: opacity),
                        if (reading && b.s.reviews > 0 && fold == 0)
                          Positioned(
                            right: -10,
                            top: -6,
                            child: Container(
                              padding: const EdgeInsets.symmetric(
                                horizontal: 6,
                                vertical: 2,
                              ),
                              decoration: BoxDecoration(
                                color: T.coral500,
                                borderRadius: BorderRadius.circular(T.rPill),
                              ),
                              child: Text(
                                '${b.s.reviews}',
                                style: const TextStyle(
                                  color: T.navy950,
                                  fontSize: 11,
                                  fontWeight: FontWeight.w800,
                                ),
                              ),
                            ),
                          ),
                      ],
                    ),
                  ),
                ),
              );
            }

            final back = placed.where((b) => b.depth < 0).toList()
              ..sort((a, b) => a.depth.compareTo(b.depth));
            final front = placed.where((b) => b.depth >= 0).toList()
              ..sort((a, b) => a.depth.compareTo(b.depth));
            return Stack(
              clipBehavior: Clip.none,
              children: [
                for (final b in back) badge(b),
                Positioned.fill(child: Center(child: widget.center)),
                for (final b in front) badge(b),
              ],
            );
          },
        ),
      ),
    );
  }
}

/// Finished shops (with a tick and their count) and shops without the
/// product, under the orbit.
class OrbitDoneRow extends StatelessWidget {
  final List<OrbitShop> shops;
  const OrbitDoneRow({super.key, required this.shops});
  @override
  Widget build(BuildContext context) {
    final done = shops
        .where((s) => s.state == OrbitState.done || s.state == OrbitState.gone)
        .toList();
    if (done.isEmpty) return const SizedBox.shrink();
    return Wrap(
      alignment: WrapAlignment.center,
      spacing: 8,
      runSpacing: 8,
      children: [
        for (final s in done)
          Container(
            padding: const EdgeInsets.fromLTRB(4, 4, 12, 4),
            decoration: BoxDecoration(
              color: s.state == OrbitState.done
                  ? const Color(0x1F5ED39A)
                  : const Color(0x0FFFFFFF),
              borderRadius: BorderRadius.circular(T.rPill),
              border: Border.all(
                color: s.state == OrbitState.done
                    ? const Color(0x665ED39A)
                    : T.glassBorder,
              ),
            ),
            child: Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                ShopBadge(
                  s.platform,
                  size: 24,
                  fade: s.state == OrbitState.done ? 1 : 0.5,
                ),
                const SizedBox(width: 6),
                if (s.state == OrbitState.done)
                  const Icon(Icons.check_rounded, size: 14, color: T.good),
                if (s.state == OrbitState.done) const SizedBox(width: 3),
                Text(
                  '${s.label} · ${s.note}',
                  style: TextStyle(
                    color: s.state == OrbitState.done ? T.cream50 : T.label,
                    fontSize: 12,
                    fontWeight: FontWeight.w600,
                  ),
                ),
              ],
            ),
          ),
      ],
    );
  }
}
