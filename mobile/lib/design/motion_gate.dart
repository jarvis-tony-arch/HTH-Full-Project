import 'package:flutter/widgets.dart';

/// While a screen transition runs, ambient motion (the drifting background
/// glow) pauses, so the transition gets every frame to itself. Measured on
/// the emulator: the drifting glow alone made the glass blur redraw every
/// frame; with it paused, an idle screen draws nothing.
class MotionGate {
  MotionGate._();

  /// Number of transitions running now; ambient motion runs only at 0.
  static final busy = ValueNotifier<int>(0);

  static final observer = _GateObserver();

  /// Holds the gate while [animation] is moving (pushes and pops alike).
  static void watch(Animation<double>? animation) {
    if (animation == null || _watched[animation] == true) return;
    _watched[animation] = true;
    var holding = false;
    void update(AnimationStatus s) {
      final moving = s == AnimationStatus.forward || s == AnimationStatus.reverse;
      if (moving && !holding) {
        holding = true;
        busy.value++;
      } else if (!moving && holding) {
        holding = false;
        busy.value--;
      }
    }

    animation.addStatusListener(update);
    update(animation.status);
  }

  static final _watched = Expando<bool>();
}

class _GateObserver extends NavigatorObserver {
  @override
  void didPush(Route<dynamic> route, Route<dynamic>? previousRoute) {
    if (route is TransitionRoute) MotionGate.watch(route.animation);
  }

  @override
  void didReplace({Route<dynamic>? newRoute, Route<dynamic>? oldRoute}) {
    if (newRoute is TransitionRoute) MotionGate.watch(newRoute.animation);
  }
}

/// Draws [child] from a snapshot image while any screen transition runs, so
/// a screen sitting still under (or beside) a moving one costs one image per
/// frame instead of all its cards, shadows and text. Live again when the
/// transition ends.
class SnapshotWhileMoving extends StatefulWidget {
  final Widget child;
  const SnapshotWhileMoving({super.key, required this.child});
  @override
  State<SnapshotWhileMoving> createState() => _SnapshotWhileMovingState();
}

class _SnapshotWhileMovingState extends State<SnapshotWhileMoving> {
  final _controller = SnapshotController();

  void _sync() => _controller.allowSnapshotting = MotionGate.busy.value > 0;

  @override
  void initState() {
    super.initState();
    MotionGate.busy.addListener(_sync);
    _sync();
  }

  @override
  void dispose() {
    MotionGate.busy.removeListener(_sync);
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) =>
      SnapshotWidget(controller: _controller, mode: SnapshotMode.permissive, child: widget.child);
}

/// Centre of a widget on screen, for transitions that grow from what was tapped.
Offset? globalCenterOf(BuildContext context) {
  final box = context.findRenderObject();
  if (box is! RenderBox || !box.hasSize) return null;
  return box.localToGlobal(box.size.center(Offset.zero));
}
