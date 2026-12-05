import 'dart:async';
import 'dart:math' as math;
import 'dart:typed_data';
import 'dart:ui' as ui;

import 'package:flutter/material.dart';

import 'motion_gate.dart';
import 'tokens.dart';

/// Navy canvas with a drifting coral glow seen through fluted (reeded) glass,
/// plus faint film grain. Only the glow moves, and only by transform; the
/// stripes and grain are painted once and cached.
///
/// The glow takes 24 s to cross its path, so it is moved 12 times a second,
/// not 60: it looks the same, and the glass blur on top (which must redraw
/// whenever what's behind it moves) costs a fifth as much. It holds still
/// while a screen transition runs (see [MotionGate]).
class AnimatedBackground extends StatefulWidget {
  final Widget? child;
  final bool animate;
  const AnimatedBackground({super.key, this.child, this.animate = true});

  @override
  State<AnimatedBackground> createState() => _AnimatedBackgroundState();
}

class _AnimatedBackgroundState extends State<AnimatedBackground> {
  // All backgrounds share one clock, so a second copy (e.g. a cover over web
  // pages) shows the glow in exactly the same place: no jump.
  static final _clock = Stopwatch()..start();
  static const _step = Duration(milliseconds: 83); // ~12 updates a second
  final _tick = ValueNotifier<int>(0);
  Timer? _timer;

  /// 0 → 1 → 0 over two ambient periods, eased.
  double get _phase {
    final p = (_clock.elapsedMilliseconds % (T.ambient.inMilliseconds * 2)) / T.ambient.inMilliseconds;
    return T.loop.transform(p <= 1 ? p : 2 - p);
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (widget.animate && !T.reduceMotion(context)) {
      // Only ticks; the position comes from the shared clock, so a paused
      // glow picks up exactly where the clock says, with no jump.
      _timer ??= Timer.periodic(_step, (_) {
        if (MotionGate.busy.value == 0) _tick.value++;
      });
    } else {
      _timer?.cancel();
      _timer = null;
    }
  }

  @override
  void dispose() {
    _timer?.cancel();
    _tick.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Stack(fit: StackFit.expand, children: [
      // Base: slate-blue on the left fading into navy.
      const DecoratedBox(
        decoration: BoxDecoration(
          gradient: LinearGradient(
            begin: Alignment.centerLeft,
            end: Alignment.centerRight,
            colors: [T.slate, T.navy900, T.navy950],
            stops: [0, 0.55, 1],
          ),
        ),
      ),
      // The coral/salmon glow, centre-right, drifting slowly.
      LayoutBuilder(builder: (context, box) {
        final d = math.max(box.maxWidth * 1.7, box.maxHeight * 0.8);
        final blob = RepaintBoundary(
          child: SizedBox(
            width: d,
            height: d,
            child: const DecoratedBox(
              decoration: BoxDecoration(
                shape: BoxShape.circle,
                gradient: RadialGradient(
                  colors: [Color(0xA6FF6B57), Color(0x59F58C74), Color(0x1F8E5C8A), Color(0x00121B45)],
                  stops: [0, 0.32, 0.62, 1],
                ),
              ),
            ),
          ),
        );
        return AnimatedBuilder(
          animation: _tick,
          child: blob,
          builder: (_, child) {
            final t = _phase;
            // OverflowBox lets the glow keep its own size instead of being
            // stretched to the screen, so its centre lands centre-right.
            return OverflowBox(
              alignment: Alignment.topLeft,
              minWidth: d,
              maxWidth: d,
              minHeight: d,
              maxHeight: d,
              child: Transform.translate(
                offset: Offset(
                  box.maxWidth * 0.72 - d / 2 + box.maxWidth * 0.12 * (t - 0.5),
                  box.maxHeight * 0.40 - d / 2 + box.maxHeight * 0.08 * math.sin(t * math.pi),
                ),
                child: Transform.scale(scale: 0.95 + 0.08 * t, child: child),
              ),
            );
          },
        );
      }),
      // Soft vignette into navy at the edges.
      const DecoratedBox(
        decoration: BoxDecoration(
          gradient: RadialGradient(
            center: Alignment(0.3, -0.1),
            radius: 1.25,
            colors: [Color(0x00121B45), Color(0x990B1230)],
            stops: [0.5, 1],
          ),
        ),
      ),
      // Fluted glass + grain, painted once.
      const RepaintBoundary(child: CustomPaint(painter: _FlutedGlassPainter())),
      const RepaintBoundary(child: _Grain()),
      if (widget.child != null) widget.child!,
    ]);
  }
}

/// Fine vertical reeds: a light edge, a dark edge, every 8px.
class _FlutedGlassPainter extends CustomPainter {
  const _FlutedGlassPainter();
  @override
  void paint(Canvas canvas, Size size) {
    final paint = Paint()
      ..shader = ui.Gradient.linear(
        Offset.zero,
        const Offset(8, 0),
        const [Color(0x00FFFFFF), Color(0x12FFFFFF), Color(0x00FFFFFF), Color(0x1A000000), Color(0x00000000)],
        const [0, 0.25, 0.5, 0.8, 1],
        TileMode.repeated,
      );
    canvas.drawRect(Offset.zero & size, paint);
  }

  @override
  bool shouldRepaint(covariant CustomPainter oldDelegate) => false;
}

/// Very faint film grain from a small generated noise tile.
class _Grain extends StatefulWidget {
  const _Grain();
  @override
  State<_Grain> createState() => _GrainState();
}

class _GrainState extends State<_Grain> {
  static ui.Image? _tile;

  @override
  void initState() {
    super.initState();
    if (_tile == null) _make();
  }

  void _make() {
    const n = 96;
    final r = math.Random(7);
    final px = Uint8List(n * n * 4);
    for (var i = 0; i < n * n; i++) {
      final v = r.nextInt(256);
      px[i * 4] = v;
      px[i * 4 + 1] = v;
      px[i * 4 + 2] = v;
      px[i * 4 + 3] = 255;
    }
    ui.decodeImageFromPixels(px, n, n, ui.PixelFormat.rgba8888, (img) {
      _tile = img;
      if (mounted) setState(() {});
    });
  }

  @override
  Widget build(BuildContext context) {
    final tile = _tile;
    if (tile == null) return const SizedBox.expand();
    // The 4.5% strength is in the paint itself: an Opacity widget here would
    // make a full-screen off-screen layer on every frame.
    return CustomPaint(painter: _TilePainter(tile), size: Size.infinite);
  }
}

class _TilePainter extends CustomPainter {
  final ui.Image tile;
  _TilePainter(this.tile);
  @override
  void paint(Canvas canvas, Size size) {
    final paint = Paint()
      ..blendMode = BlendMode.overlay
      ..color = const Color.fromRGBO(0, 0, 0, 0.045)
      ..shader = ImageShader(tile, TileMode.repeated, TileMode.repeated, Matrix4.identity().storage);
    canvas.drawRect(Offset.zero & size, paint);
  }

  @override
  bool shouldRepaint(covariant _TilePainter old) => old.tile != tile;
}
