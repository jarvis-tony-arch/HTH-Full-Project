import 'dart:ui' as ui;

import 'package:flutter/material.dart';

import 'tokens.dart';

/// The HTH mark (review bubble + verdict tick), same shapes as the launcher
/// icon. [draw] traces the bubble outline in cream, [fill] fills it softly,
/// [tick] draws the coral tick. All 1.0 = the finished logo.
class LogoMark extends StatelessWidget {
  final double size;
  final double draw;
  final double fill;
  final double tick;
  const LogoMark({super.key, this.size = 32, this.draw = 1, this.fill = 1, this.tick = 1});

  @override
  Widget build(BuildContext context) => CustomPaint(
        size: Size.square(size),
        painter: _LogoPainter(draw, fill, tick),
      );
}

class _LogoPainter extends CustomPainter {
  final double draw, fill, tick;
  _LogoPainter(this.draw, this.fill, this.tick);

  // Shapes in the 108-unit adaptive-icon canvas; the mark spans x 30–78, y 29–79.
  static Path _bubble() {
    const r = Radius.circular(11);
    return Path()
      ..moveTo(41, 29)
      ..lineTo(67, 29)
      ..arcToPoint(const Offset(78, 40), radius: r)
      ..lineTo(78, 56)
      ..arcToPoint(const Offset(67, 67), radius: r)
      ..lineTo(54, 67)
      ..lineTo(35, 79)
      ..lineTo(39, 67)
      ..lineTo(41, 67)
      ..arcToPoint(const Offset(30, 56), radius: r)
      ..lineTo(30, 40)
      ..arcToPoint(const Offset(41, 29), radius: r)
      ..close();
  }

  static Path _tick() => Path()
    ..moveTo(41, 48)
    ..lineTo(50, 57)
    ..lineTo(67, 40);

  static Path _partial(Path p, double t) {
    if (t >= 1) return p;
    final out = Path();
    for (final m in p.computeMetrics()) {
      out.addPath(m.extractPath(0, m.length * t.clamp(0, 1)), Offset.zero);
    }
    return out;
  }

  @override
  void paint(Canvas canvas, Size size) {
    // Fit the 48 x 50 mark area into the square, centred.
    final s = size.width / 52;
    canvas.save();
    canvas.translate(size.width / 2 - 54 * s, size.height / 2 - 54 * s);
    canvas.scale(s);
    final bubble = _bubble();
    if (fill > 0) {
      canvas.drawPath(bubble, Paint()..color = T.cream50.withValues(alpha: fill.clamp(0, 1)));
    }
    if (draw > 0 && fill < 1) {
      canvas.drawPath(
        _partial(bubble, draw),
        Paint()
          ..color = T.cream50
          ..style = PaintingStyle.stroke
          ..strokeWidth = 2.4
          ..strokeJoin = StrokeJoin.round
          ..strokeCap = StrokeCap.round,
      );
    }
    if (tick > 0) {
      canvas.drawPath(
        _partial(_tick(), tick),
        Paint()
          ..color = T.coral500
          ..style = PaintingStyle.stroke
          ..strokeWidth = 6.5
          ..strokeJoin = StrokeJoin.round
          ..strokeCap = StrokeCap.round,
      );
    }
    canvas.restore();
  }

  @override
  bool shouldRepaint(covariant _LogoPainter o) => o.draw != draw || o.fill != fill || o.tick != tick;
}

/// Small logo + wordmark for the top bar.
class LogoLockup extends StatelessWidget {
  const LogoLockup({super.key});
  @override
  Widget build(BuildContext context) => Semantics(
        label: 'HTH',
        excludeSemantics: true,
        child: Row(mainAxisSize: MainAxisSize.min, children: [
          const LogoMark(size: 30),
          const SizedBox(width: 8),
          Text('HTH',
              style: TextStyle(
                color: T.cream50,
                fontSize: 19,
                fontWeight: FontWeight.w700,
                letterSpacing: 2,
                fontFeatures: const [ui.FontFeature.tabularFigures()],
              )),
        ]),
      );
}
