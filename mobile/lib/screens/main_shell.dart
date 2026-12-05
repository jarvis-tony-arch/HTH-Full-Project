import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../design/background.dart';
import '../design/glass.dart';
import '../design/haptics.dart';
import '../design/logo.dart';
import '../design/motion_gate.dart';
import '../design/tokens.dart';
import '../providers/tickets_provider.dart';
import '../widgets/motion.dart';
import 'home_screen.dart';
import 'tickets_screen.dart';
import 'dashboard_screen.dart';
import 'settings_screen.dart';

/// Route name of Company triage mode, so its screens can return to its home
/// (and only leave triage mode when the user asks to).
const triageRouteName = '/triage';

/// Opens triage mode (or comes back from it) with the same soft fade and rise
/// as HTH's own screens, so the switch feels like one app.
Route<R> triageRoute<R>(Widget page) => PageRouteBuilder<R>(
      settings: const RouteSettings(name: triageRouteName),
      transitionDuration: const Duration(milliseconds: 420),
      reverseTransitionDuration: const Duration(milliseconds: 320),
      pageBuilder: (_, __, ___) => page,
      transitionsBuilder: (context, anim, _, child) {
        final a = CurvedAnimation(parent: anim, curve: T.enter, reverseCurve: Curves.easeInCubic);
        return FadeTransition(
          opacity: a,
          child: SlideTransition(
            position: Tween(begin: const Offset(0, 0.03), end: Offset.zero).animate(a),
            child: child,
          ),
        );
      },
    );

/// Switching between HTH and Company triage mode: a circle grows from what
/// you tapped until it fills the screen, and shrinks back into the HTH button
/// when you leave (Material's "container transform" idea, with a circle as
/// the container). The new screen also settles from 96% to full size, for a
/// little depth ("shared axis Z").
///
/// Built to stay smooth: the page is drawn once into its own layer
/// (RepaintBoundary) and only the clip and scale change per frame; once fully
/// open there is no clip at all; the screen underneath stops being drawn
/// (opaque route); ambient motion pauses meanwhile (MotionGate); and the one
/// heavy frame that builds the new screen happens while the circle is still a
/// dot, where it can't be seen.
class ModeSwitchRoute<R> extends PageRoute<R> {
  ModeSwitchRoute({required this.builder, this.origin}) : super(settings: const RouteSettings(name: triageRouteName));

  final WidgetBuilder builder;

  /// Where the circle grows from, and shrinks back to (screen coordinates).
  Offset? origin;

  /// While the circle moves, the screen is drawn once into an image and only
  /// that image is clipped and scaled per frame (how Flutter's own Android
  /// page transitions stay smooth on Impeller, which has no raster cache).
  final _snapshot = SnapshotController();

  @override
  void install() {
    super.install();
    animation!.addStatusListener((s) {
      _snapshot.allowSnapshotting = s == AnimationStatus.forward || s == AnimationStatus.reverse;
    });
  }

  @override
  void dispose() {
    _snapshot.dispose();
    super.dispose();
  }

  // Material 3 "emphasized" easing: decelerate in, accelerate out.
  static const _in = Cubic(0.05, 0.7, 0.1, 1.0);
  static const _out = Cubic(0.3, 0.0, 0.8, 0.15);

  @override
  Duration get transitionDuration => const Duration(milliseconds: 500);
  @override
  Duration get reverseTransitionDuration => const Duration(milliseconds: 380);
  @override
  bool get opaque => true;
  @override
  bool get maintainState => true;
  @override
  Color? get barrierColor => null;
  @override
  String? get barrierLabel => null;

  @override
  Widget buildPage(BuildContext context, Animation<double> animation, Animation<double> secondaryAnimation) =>
      builder(context);

  @override
  Widget buildTransitions(BuildContext context, Animation<double> animation, Animation<double> secondaryAnimation,
      Widget child) {
    if (T.reduceMotion(context)) return FadeTransition(opacity: animation, child: child);
    final curved = CurvedAnimation(parent: animation, curve: _in, reverseCurve: _out);
    // The new screen's own animations wait until it is fully open.
    final page = SnapshotWidget(
      controller: _snapshot,
      // Falls back to live drawing if the screen holds a platform view.
      mode: SnapshotMode.permissive,
      child: InstantEntrance(
        arrival: animation,
        child: AnimatedBuilder(
          animation: animation,
          child: child,
          builder: (_, child) => TickerMode(enabled: animation.status == AnimationStatus.completed, child: child!),
        ),
      ),
    );
    return AnimatedBuilder(
      animation: curved,
      child: page,
      builder: (context, page) {
        final t = curved.value;
        // Fully open and at rest: no clip, no transform. (Not just "t is 1":
        // the first frame of closing also has t = 1, and needs the background.)
        if (animation.status == AnimationStatus.completed) return page!;
        final size = MediaQuery.sizeOf(context);
        final c = origin ?? Offset(size.width / 2, size.height - 80);
        // Far enough to cover the farthest corner.
        final far = [Offset.zero, Offset(size.width, 0), Offset(0, size.height), Offset(size.width, size.height)]
            .map((p) => (p - c).distance)
            .reduce(math.max);
        // Inside the circle: the app background (a still copy that lines up
        // exactly with the one behind, as they share one clock) and the new
        // screen on top. Without it, the screen underneath would show
        // through the see-through glass.
        return ClipPath(
          clipper: _CircleClip(c, far * t),
          child: Stack(fit: StackFit.expand, children: [
            const AnimatedBackground(animate: false),
            Transform.scale(
              scale: 0.96 + 0.04 * t,
              origin: c - Offset(size.width / 2, size.height / 2),
              child: page,
            ),
          ]),
        );
      },
    );
  }
}

class _CircleClip extends CustomClipper<Path> {
  final Offset center;
  final double radius;
  _CircleClip(this.center, this.radius);
  @override
  Path getClip(Size size) => Path()..addOval(Rect.fromCircle(center: center, radius: radius));
  @override
  bool shouldReclip(_CircleClip old) => old.radius != radius || old.center != center;
}

/// Company triage mode: Home, Tickets, Agent, Settings in HTH's floating glass
/// bar, with a "Back to HTH" button always next to it. Android back goes to
/// the Home tab first, then back to HTH.
class MainShell extends StatelessWidget {
  const MainShell({super.key});

  /// Any screen can switch tabs with: MainShell.tab.value = 1;
  static final ValueNotifier<int> tab = ValueNotifier<int>(0);

  /// Back to HTH. [from] is where the circle shrinks into (the HTH button).
  static void exitToHth(BuildContext context, {Offset? from}) {
    final route = ModalRoute.of(context);
    if (route is ModeSwitchRoute && from != null) route.origin = from;
    Navigator.of(context).popUntil((r) => r.isFirst);
    tab.value = 0;
  }

  @override
  Widget build(BuildContext context) {
    return ValueListenableBuilder<int>(
      valueListenable: tab,
      builder: (context, index, _) {
        final pages = const <Widget>[
          HomeScreen(),
          TicketsScreen(),
          DashboardScreen(),
          SettingsScreen(),
        ];
        return PopScope(
          canPop: index == 0,
          onPopInvokedWithResult: (didPop, _) {
            if (!didPop) tab.value = 0;
          },
          child: Scaffold(
            backgroundColor: Colors.transparent,
            body: AnimatedSwitcher(
              duration: const Duration(milliseconds: 280),
              switchInCurve: T.enter,
              transitionBuilder: (child, anim) => FadeTransition(
                opacity: anim,
                child: SlideTransition(
                  position: Tween<Offset>(begin: const Offset(0, 0.02), end: Offset.zero).animate(anim),
                  child: child,
                ),
              ),
              child: KeyedSubtree(key: ValueKey<int>(index), child: pages[index]),
            ),
            bottomNavigationBar: _TriageBar(index: index, onTap: (i) => tab.value = i),
          ),
        );
      },
    );
  }
}

class _TriageBar extends StatelessWidget {
  final int index;
  final ValueChanged<int> onTap;
  const _TriageBar({required this.index, required this.onTap});

  @override
  Widget build(BuildContext context) {
    final open = context.watch<TicketsProvider>().tickets.where((t) => t.status != 'RESOLVED').length;
    return SafeArea(
      top: false,
      child: Padding(
        padding: const EdgeInsets.fromLTRB(12, 6, 12, 12),
        child: Row(children: [
          Builder(
            builder: (button) => _BackToHth(onTap: () {
              Haptic.tap();
              MainShell.exitToHth(context, from: globalCenterOf(button));
            }),
          ),
          const SizedBox(width: 8),
          Expanded(
            child: NavPill(
              compact: true,
              index: index,
              onSelect: onTap,
              items: [
                const NavItem(Icons.home_rounded, 'Home'),
                NavItem(Icons.confirmation_number_rounded, open > 0 ? 'Tickets ($open)' : 'Tickets'),
                const NavItem(Icons.dashboard_rounded, 'Agent'),
                const NavItem(Icons.settings_rounded, 'Settings'),
              ],
            ),
          ),
        ]),
      ),
    );
  }
}

/// Round glass button with the HTH mark: leaves triage mode.
class _BackToHth extends StatelessWidget {
  final VoidCallback onTap;
  const _BackToHth({required this.onTap});
  @override
  Widget build(BuildContext context) {
    return Tooltip(
      message: 'Back to HTH',
      child: Semantics(
        button: true,
        label: 'Back to HTH',
        excludeSemantics: true,
        child: Material(
          color: const Color(0x2E0B1230),
          shape: const CircleBorder(side: BorderSide(color: T.glassBorder)),
          clipBehavior: Clip.antiAlias,
          child: InkWell(
            onTap: onTap,
            child: const SizedBox(
              width: 64,
              height: 64,
              child: Column(mainAxisAlignment: MainAxisAlignment.center, children: [
                LogoMark(size: 26),
                SizedBox(height: 2),
                Text('HTH', style: TextStyle(color: T.cream200, fontSize: 10, fontWeight: FontWeight.w700, letterSpacing: 1)),
              ]),
            ),
          ),
        ),
      ),
    );
  }
}
