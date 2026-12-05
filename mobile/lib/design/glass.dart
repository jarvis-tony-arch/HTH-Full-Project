import 'dart:ui' as ui;

import 'package:flutter/material.dart';
import 'package:shimmer/shimmer.dart';

import 'motion_gate.dart';
import 'haptics.dart';
import 'tokens.dart';

/// Shrinks to 0.97 while pressed (micro-interaction, 180ms).
class PressScale extends StatefulWidget {
  final Widget child;
  final bool enabled;
  const PressScale({super.key, required this.child, this.enabled = true});
  @override
  State<PressScale> createState() => _PressScaleState();
}

class _PressScaleState extends State<PressScale> {
  bool _down = false;
  void _set(bool v) {
    if (widget.enabled && _down != v) setState(() => _down = v);
  }

  @override
  Widget build(BuildContext context) {
    return Listener(
      onPointerDown: (_) => _set(true),
      onPointerUp: (_) => _set(false),
      onPointerCancel: (_) => _set(false),
      child: AnimatedScale(
        scale: _down && !T.reduceMotion(context) ? 0.97 : 1,
        duration: T.micro,
        curve: T.enter,
        child: widget.child,
      ),
    );
  }
}

/// Frosted glass panel: 8% white, thin 14% border, 22px corners, soft shadow.
/// [blur] adds a real backdrop blur; keep it to one or two panels per screen.
class GlassCard extends StatelessWidget {
  final Widget child;
  final EdgeInsetsGeometry padding;
  final VoidCallback? onTap;
  final bool blur;
  final double radius;
  final Color? tint;
  const GlassCard({
    super.key,
    required this.child,
    this.padding = const EdgeInsets.all(T.gutter),
    this.onTap,
    this.blur = false,
    this.radius = T.rCard,
    this.tint,
  });

  @override
  Widget build(BuildContext context) {
    final shape = BorderRadius.circular(radius);
    Widget body = Material(
      type: MaterialType.transparency,
      child: InkWell(
        onTap: onTap,
        borderRadius: shape,
        splashColor: T.glassRaised,
        highlightColor: const Color(0x0AFFFFFF),
        child: Padding(padding: padding, child: child),
      ),
    );
    body = DecoratedBox(
      decoration: BoxDecoration(
        color: tint ?? T.glass,
        borderRadius: shape,
        border: Border.all(color: T.glassBorder),
      ),
      child: body,
    );
    if (blur) {
      body = ClipRRect(
        borderRadius: shape,
        child: GlassBlur(child: body),
      );
    }
    body = DecoratedBox(decoration: BoxDecoration(borderRadius: shape, boxShadow: T.shadow), child: body);
    return onTap == null ? body : PressScale(child: body);
  }
}

/// Fully rounded pill button. Primary: coral with navy text and a soft glow.
/// Secondary: glass with a border and cream text.
class PillButton extends StatefulWidget {
  final String label;
  final IconData? icon;
  final VoidCallback? onPressed;
  final bool primary;
  final bool expand;
  const PillButton(this.label, {super.key, this.icon, this.onPressed, this.expand = false}) : primary = true;
  const PillButton.secondary(this.label, {super.key, this.icon, this.onPressed, this.expand = false}) : primary = false;

  @override
  State<PillButton> createState() => _PillButtonState();
}

class _PillButtonState extends State<PillButton> {
  bool _down = false;

  @override
  Widget build(BuildContext context) {
    final enabled = widget.onPressed != null;
    final reduce = T.reduceMotion(context);
    final fg = widget.primary ? T.navy950 : T.cream50;
    final content = Row(
      mainAxisSize: widget.expand ? MainAxisSize.max : MainAxisSize.min,
      mainAxisAlignment: MainAxisAlignment.center,
      children: [
        Flexible(
          child: Text(widget.label,
              overflow: TextOverflow.ellipsis,
              style: TextStyle(color: fg, fontSize: 16, fontWeight: FontWeight.w700, letterSpacing: -0.1)),
        ),
        if (widget.icon != null) ...[
          const SizedBox(width: 10),
          Container(
            width: 26,
            height: 26,
            decoration: BoxDecoration(
              color: widget.primary ? const Color(0x220B1230) : T.glassRaised,
              shape: BoxShape.circle,
            ),
            child: Icon(widget.icon, size: 16, color: fg),
          ),
        ],
      ],
    );
    return Semantics(
      button: true,
      enabled: enabled,
      label: widget.label,
      excludeSemantics: true,
      child: GestureDetector(
        onTapDown: enabled ? (_) => setState(() => _down = true) : null,
        onTapUp: enabled ? (_) => setState(() => _down = false) : null,
        onTapCancel: enabled ? () => setState(() => _down = false) : null,
        onTap: widget.onPressed == null
            ? null
            : () {
                Haptic.tap();
                widget.onPressed!();
              },
        child: AnimatedOpacity(
          opacity: enabled ? 1 : 0.45,
          duration: T.micro,
          child: AnimatedScale(
            scale: _down && !reduce ? 0.97 : 1,
            duration: T.micro,
            curve: T.enter,
            child: AnimatedContainer(
              duration: T.micro,
              curve: T.enter,
              constraints: const BoxConstraints(minHeight: 52, minWidth: 52),
              padding: EdgeInsets.fromLTRB(22, 0, widget.icon != null ? 12 : 22, 0),
              transform: Matrix4.translationValues(0, _down && !reduce ? -2 : 0, 0),
              decoration: BoxDecoration(
                color: widget.primary ? (_down ? T.coral400 : T.coral500) : (_down ? T.glassRaised : T.glass),
                borderRadius: BorderRadius.circular(T.rPill),
                border: widget.primary ? null : Border.all(color: T.glassBorder),
                boxShadow: widget.primary && enabled ? T.glow(_down ? 1.5 : 1) : null,
              ),
              child: content,
            ),
          ),
        ),
      ),
    );
  }
}

/// Small rounded badge. Coral by default; pass [color] for verdict colours.
class GlassBadge extends StatelessWidget {
  final String text;
  final Color color;
  final bool solid;
  final IconData? icon;
  const GlassBadge(this.text, {super.key, this.color = T.coral500, this.solid = false, this.icon});
  @override
  Widget build(BuildContext context) {
    final fg = solid ? T.navy950 : color;
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
      decoration: BoxDecoration(
        color: solid ? color : color.withValues(alpha: 0.16),
        borderRadius: BorderRadius.circular(T.rPill),
        border: solid ? null : Border.all(color: color.withValues(alpha: 0.35)),
      ),
      child: Row(mainAxisSize: MainAxisSize.min, children: [
        if (icon != null) ...[Icon(icon, size: 13, color: fg), const SizedBox(width: 4)],
        Text(text, style: TextStyle(color: fg, fontSize: 12, fontWeight: FontWeight.w700, letterSpacing: 0.1)),
      ]),
    );
  }
}

/// Small caps label above a section.
class SectionTitle extends StatelessWidget {
  final String text;
  final Widget? trailing;
  const SectionTitle(this.text, {super.key, this.trailing});
  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.only(bottom: T.s1 + 2, left: 4),
        child: Row(children: [
          Expanded(
            child: Text(text.toUpperCase(),
                style: const TextStyle(color: T.label, fontSize: 12, fontWeight: FontWeight.w700, letterSpacing: 1.4)),
          ),
          if (trailing != null) trailing!,
        ]),
      );
}

/// One destination in the floating bottom bar.
/// The frosted-glass blur, except while a screen transition runs: blurring
/// what's behind a moving screen is the most expensive thing on a frame, and
/// for those few hundred milliseconds the tinted glass alone looks the same.
class GlassBlur extends StatelessWidget {
  final Widget child;
  final double sigma;
  const GlassBlur({super.key, required this.child, this.sigma = 20});
  @override
  Widget build(BuildContext context) => ValueListenableBuilder<int>(
        valueListenable: MotionGate.busy,
        child: child,
        builder: (_, busy, child) => busy > 0
            ? child!
            : BackdropFilter(filter: ui.ImageFilter.blur(sigmaX: sigma, sigmaY: sigma), child: child),
      );
}

/// Card header used across the result: a small coral icon chip beside the
/// title, so every card reads as part of one designed set.
class CardTitle extends StatelessWidget {
  final IconData icon;
  final String title;
  final String? subtitle;
  const CardTitle(this.icon, this.title, {super.key, this.subtitle});
  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    return Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
      Container(
        width: 32,
        height: 32,
        decoration: BoxDecoration(color: T.coralSoft, borderRadius: BorderRadius.circular(10)),
        child: Icon(icon, size: 18, color: T.coral400),
      ),
      const SizedBox(width: 12),
      Expanded(
        child: Padding(
          padding: const EdgeInsets.only(top: 5),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text(title, style: t.titleMedium),
            if (subtitle != null) ...[
              const SizedBox(height: 2),
              Text(subtitle!, style: t.bodyMedium?.copyWith(color: T.cream200, fontSize: 13.5)),
            ],
          ]),
        ),
      ),
    ]);
  }
}

class NavItem {
  final IconData icon;
  final String label;
  const NavItem(this.icon, this.label);
}

/// Floating glass pill bar. The lighter active pill (with a tiny coral dot)
/// slides between items.
class NavPill extends StatelessWidget {
  final List<NavItem> items;
  final int index;
  final ValueChanged<int> onSelect;
  /// Icon above a smaller label, for 4+ items on a phone-width bar.
  final bool compact;
  const NavPill({super.key, required this.items, required this.index, required this.onSelect, this.compact = false});

  @override
  Widget build(BuildContext context) {
    final reduce = T.reduceMotion(context);
    return ClipRRect(
      borderRadius: BorderRadius.circular(T.rPill),
      child: GlassBlur(
        child: Container(
          height: 64,
          padding: const EdgeInsets.all(6),
          decoration: BoxDecoration(
            color: const Color(0x2E0B1230),
            borderRadius: BorderRadius.circular(T.rPill),
            border: Border.all(color: T.glassBorder),
          ),
          child: LayoutBuilder(builder: (context, box) {
            final w = box.maxWidth / items.length;
            return Stack(children: [
              AnimatedPositioned(
                duration: reduce ? Duration.zero : T.transition,
                curve: T.enter,
                left: w * index,
                top: 0,
                bottom: 0,
                width: w,
                child: Container(
                  decoration: BoxDecoration(color: T.glassRaised, borderRadius: BorderRadius.circular(T.rPill)),
                ),
              ),
              Row(children: [
                for (var i = 0; i < items.length; i++)
                  Expanded(
                    child: Semantics(
                      selected: i == index,
                      button: true,
                      label: items[i].label,
                      excludeSemantics: true,
                      child: InkWell(
                        borderRadius: BorderRadius.circular(T.rPill),
                        onTap: () {
                          if (i != index) Haptic.tap();
                          onSelect(i);
                        },
                        child: Column(mainAxisAlignment: MainAxisAlignment.center, children: [
                          Flex(direction: compact ? Axis.vertical : Axis.horizontal, mainAxisSize: MainAxisSize.min, children: [
                            Icon(items[i].icon, size: compact ? 19 : 20, color: i == index ? T.cream50 : T.label),
                            SizedBox(width: compact ? 0 : 6, height: compact ? 2 : 0),
                            Text(items[i].label,
                                maxLines: 1,
                                overflow: TextOverflow.fade,
                                softWrap: false,
                                style: TextStyle(
                                  color: i == index ? T.cream50 : T.label,
                                  fontSize: compact ? 11 : 13,
                                  fontWeight: i == index ? FontWeight.w700 : FontWeight.w600,
                                )),
                          ]),
                          SizedBox(height: compact ? 2 : 4),
                          AnimatedOpacity(
                            opacity: i == index ? 1 : 0,
                            duration: T.micro,
                            child: Container(
                              width: 4,
                              height: 4,
                              decoration: const BoxDecoration(color: T.coral500, shape: BoxShape.circle),
                            ),
                          ),
                        ]),
                      ),
                    ),
                  ),
              ]),
            ]);
          }),
        ),
      ),
    );
  }
}

/// A step or feature in a [FeatureStrip].
class StripItem {
  final IconData icon;
  final String title;
  final String subtitle;
  const StripItem(this.icon, this.title, this.subtitle);
}

/// Thin divider with a short coral segment under the active item, then a row
/// of small items (icon + two-line label). Active is coral, others cream-200.
class FeatureStrip extends StatelessWidget {
  final List<StripItem> items;
  final int active;
  final double? progress; // 0..1 fills the whole line instead of one segment
  const FeatureStrip({super.key, required this.items, required this.active, this.progress});

  @override
  Widget build(BuildContext context) {
    final reduce = T.reduceMotion(context);
    final d = reduce ? Duration.zero : T.transition;
    return LayoutBuilder(builder: (context, box) {
      final w = box.maxWidth / items.length;
      final p = progress;
      return Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        SizedBox(
          height: 2,
          child: Stack(children: [
            Container(color: T.glassBorder),
            AnimatedPositioned(
              duration: d,
              curve: T.enter,
              left: p == null ? w * active.clamp(0, items.length - 1) : 0,
              width: p == null ? w * 0.42 : box.maxWidth * p.clamp(0, 1),
              top: 0,
              bottom: 0,
              child: Container(
                decoration: BoxDecoration(
                  color: T.coral500,
                  borderRadius: BorderRadius.circular(2),
                  boxShadow: [BoxShadow(color: T.coral500.withValues(alpha: 0.6), blurRadius: 8)],
                ),
              ),
            ),
          ]),
        ),
        const SizedBox(height: 14),
        Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
          for (var i = 0; i < items.length; i++)
            Expanded(
              child: AnimatedDefaultTextStyle(
                duration: d,
                style: TextStyle(
                  color: i == active ? T.coral500 : T.cream200,
                  fontSize: 13,
                  fontWeight: FontWeight.w700,
                  height: 1.3,
                ),
                child: Padding(
                  padding: const EdgeInsets.only(right: 8),
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    TweenAnimationBuilder<Color?>(
                      tween: ColorTween(end: i == active ? T.coral500 : T.cream200),
                      duration: d,
                      builder: (_, c, __) => Icon(items[i].icon, size: 20, color: c),
                    ),
                    const SizedBox(height: 8),
                    Text(items[i].title),
                    Text(items[i].subtitle,
                        style: TextStyle(
                            fontWeight: FontWeight.w500, color: i == active ? T.coral400 : T.label, fontSize: 12)),
                  ]),
                ),
              ),
            ),
        ]),
      ]);
    });
  }
}

/// Glass-style skeleton with a soft shimmer (instead of spinners).
class GlassSkeleton extends StatelessWidget {
  final List<double> lines; // widths as fractions of the card
  const GlassSkeleton({super.key, this.lines = const [0.55, 0.9, 0.75, 0.4]});
  @override
  Widget build(BuildContext context) {
    Widget bar(double f, double h) => FractionallySizedBox(
          widthFactor: f,
          child: Container(
            height: h,
            margin: const EdgeInsets.only(bottom: 12),
            decoration: BoxDecoration(color: T.glassRaised, borderRadius: BorderRadius.circular(8)),
          ),
        );
    final body = Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      bar(lines.first, 22),
      for (final f in lines.skip(1)) bar(f, 12),
    ]);
    return GlassCard(
      child: T.reduceMotion(context)
          ? body
          : Shimmer.fromColors(
              baseColor: const Color(0x33FFFFFF),
              highlightColor: const Color(0x66FFF8EC),
              period: const Duration(milliseconds: 1600),
              child: body,
            ),
    );
  }
}

/// Fade + rise (or slide from the side) entrance, staggered by [index].
/// Waits for the splash to finish; reduce-motion makes it a plain fade.
class Reveal extends StatefulWidget {
  final Widget child;
  final int index;
  final Offset from;
  const Reveal({super.key, required this.child, this.index = 0, this.from = const Offset(0, 20)});
  const Reveal.fromRight({super.key, required this.child, this.index = 0}) : from = const Offset(32, 0);
  const Reveal.drop({super.key, required this.child, this.index = 0}) : from = const Offset(0, -16);

  @override
  State<Reveal> createState() => _RevealState();
}

class _RevealState extends State<Reveal> with SingleTickerProviderStateMixin {
  // The stagger delay is the start of the animation itself (an Interval), not
  // a separate timer, so leaving a screen early leaves nothing running.
  static const _run = 650;
  late final int _delay = T.stagger.inMilliseconds * widget.index.clamp(0, 10);
  late final AnimationController _c = AnimationController(vsync: this, duration: Duration(milliseconds: _run + _delay));
  late Animation<double> _a = CurvedAnimation(parent: _c, curve: Interval(_delay / (_run + _delay), 1, curve: T.enter));
  bool _queued = false;

  @override
  void initState() {
    super.initState();
    AppIntro.ready.addListener(_maybeStart);
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _maybeStart();
  }

  void _maybeStart() {
    if (!mounted || _queued || !AppIntro.ready.value) return;
    _queued = true;
    if (T.reduceMotion(context)) {
      _c.duration = const Duration(milliseconds: 200);
      _a = CurvedAnimation(parent: _c, curve: Curves.linear);
    }
    _c.forward();
  }

  @override
  void dispose() {
    AppIntro.ready.removeListener(_maybeStart);
    _c.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final reduce = T.reduceMotion(context);
    final a = _a;
    return AnimatedBuilder(
      animation: a,
      child: widget.child,
      builder: (_, child) => Opacity(
        opacity: a.value,
        child: reduce ? child : Transform.translate(offset: widget.from * (1 - a.value), child: child),
      ),
    );
  }
}

/// Page transition: incoming fades in and rises 20px; outgoing fades out
/// (no ghosting over the shared background). Plain fade with reduce-motion.
class GlassPageTransitionsBuilder extends PageTransitionsBuilder {
  const GlassPageTransitionsBuilder();
  @override
  Duration get transitionDuration => T.transition;
  @override
  Duration get reverseTransitionDuration => const Duration(milliseconds: 300);

  @override
  Widget buildTransitions<R>(PageRoute<R> route, BuildContext context, Animation<double> animation,
      Animation<double> secondaryAnimation, Widget child) {
    final reduce = T.reduceMotion(context);
    final inA = CurvedAnimation(parent: animation, curve: T.enter, reverseCurve: Curves.easeInCubic);
    final outA = CurvedAnimation(parent: secondaryAnimation, curve: T.enter);
    return AnimatedBuilder(
      animation: Listenable.merge([inA, outA]),
      child: child,
      builder: (_, child) {
        final o = (inA.value * (1 - outA.value)).clamp(0.0, 1.0);
        final dy = reduce ? 0.0 : 20 * (1 - inA.value) - 12 * outA.value;
        return Opacity(opacity: o, child: Transform.translate(offset: Offset(0, dy), child: child));
      },
    );
  }
}
