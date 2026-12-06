import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../../design/glass.dart';
import '../../design/haptics.dart';
import '../../design/tokens.dart';
import '../account/free_checks.dart';
import '../reviews/result_screen.dart';
import '../reviews/rtheme.dart';

/// First-time help for the review app: a three-screen intro after the
/// splash, a "new here?" card on the Check tab, and a few tips on the first
/// result.
///
/// All of it lives in this file. To go back to the app as it was before,
/// set [FirstRun.enabled] to false (or revert the commit that added it). The
/// old triage intro (screens/onboarding_screen.dart) is not touched.
class FirstRun {
  FirstRun._();

  static const enabled = true;
  static const _introKey = 'hth_intro_seen_v1';
  static const _tipsKey = 'hth_result_tips_seen_v1';

  static Future<bool> _flag(String key) async {
    try {
      return (await SharedPreferences.getInstance()).getBool(key) ?? false;
    } catch (_) {
      return true; // can't tell: don't nag
    }
  }

  static Future<void> _set(String key) async {
    try {
      await (await SharedPreferences.getInstance()).setBool(key, true);
    } catch (_) {}
  }

  /// After the splash, the first time only. Skipped when the app was opened
  /// by sharing a product (the check is already on screen); it shows next time.
  static Future<void> showIfNew(BuildContext context) async {
    if (!enabled || await _flag(_introKey)) return;
    if (!context.mounted || Navigator.of(context).canPop()) return;
    await _set(_introKey);
    if (context.mounted) await showIntro(context);
  }

  /// True once: the first result someone opens gets the tips.
  static Future<bool> takeResultTips() async {
    if (!enabled || await _flag(_tipsKey)) return false;
    await _set(_tipsKey);
    return true;
  }
}

/// Opens the intro (also from the menu: "How HTH works").
Future<void> showIntro(BuildContext context) => Navigator.of(context).push(PageRouteBuilder<void>(
      transitionDuration: T.transition,
      reverseTransitionDuration: T.micro,
      pageBuilder: (_, _, _) => const ReviewIntro(),
      transitionsBuilder: (_, a, _, child) => FadeTransition(opacity: CurvedAnimation(parent: a, curve: T.enter), child: child),
    ));

/// Opens the first bundled demo product (real reviews collected earlier).
Future<void> openSampleResult(BuildContext context, {bool replace = false}) async {
  Map<String, dynamic>? result;
  try {
    final index = jsonDecode(await rootBundle.loadString('assets/demo/index.json')) as Map;
    final first = (index['products'] as List).first as Map;
    result = (jsonDecode(await rootBundle.loadString(first['file'] as String)) as Map).cast<String, dynamic>();
  } catch (_) {}
  if (!context.mounted) return;
  if (result == null) {
    if (replace) Navigator.of(context).pop();
    return;
  }
  final route = reviewRoute<void>(ResultScreen(result: result, demo: true));
  replace ? Navigator.of(context).pushReplacement(route) : Navigator.of(context).push(route);
}

// ─── The intro ─────────────────────────────────────────────────────────

class _Page {
  final IconData icon;
  final String title, body;
  final String? note;
  const _Page(this.icon, this.title, this.body, [this.note]);
}

const _pages = [
  _Page(
    Icons.ios_share_rounded,
    'Share any product to HTH',
    'In Amazon, Flipkart, Myntra or AJIO, open a product, tap Share and choose HTH. '
        'Or paste the product link on the Check tab.',
    "Can't see HTH when you tap Share? Tap More, then pin HTH.",
  ),
  _Page(
    Icons.menu_book_rounded,
    'We read the reviews for you',
    'HTH opens the review pages on your phone, reads hundreds of reviews and looks for the same product on other shops. '
        'It never signs in or gets past checks for you.',
  ),
  _Page(
    Icons.fact_check_rounded,
    'Get a clear answer',
    'Good buy, Buy with caution or Avoid, with the reasons, the common complaints and real buyer quotes. '
        'Then ask your own question about the product.',
    '${FreeChecks.limit} free checks, then sign in free for unlimited checks.',
  ),
];

class ReviewIntro extends StatefulWidget {
  const ReviewIntro({super.key});
  @override
  State<ReviewIntro> createState() => _ReviewIntroState();
}

class _ReviewIntroState extends State<ReviewIntro> {
  final _pager = PageController();
  int _page = 0;

  bool get _last => _page == _pages.length - 1;

  @override
  void dispose() {
    _pager.dispose();
    super.dispose();
  }

  void _next() {
    Haptic.tap();
    _pager.nextPage(duration: reduceMotion(context) ? const Duration(milliseconds: 1) : T.transition, curve: T.enter);
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: Colors.transparent,
      body: SafeArea(
        child: Column(children: [
          Align(
            alignment: Alignment.centerRight,
            child: Padding(
              padding: const EdgeInsets.fromLTRB(0, 4, 8, 0),
              child: AnimatedOpacity(
                opacity: _last ? 0 : 1,
                duration: T.micro,
                child: TextButton(
                  onPressed: _last ? null : () => Navigator.of(context).pop(),
                  child: const Text('Skip'),
                ),
              ),
            ),
          ),
          Expanded(
            child: PageView.builder(
              controller: _pager,
              itemCount: _pages.length,
              onPageChanged: (i) => setState(() => _page = i),
              itemBuilder: (_, i) => _PageBody(_pages[i], step: i + 1),
            ),
          ),
          _Dots(count: _pages.length, index: _page),
          const SizedBox(height: T.s3),
          Padding(
            padding: const EdgeInsets.fromLTRB(T.gutter, 0, T.gutter, T.s2),
            child: _last
                ? Column(children: [
                    PillButton('See a sample result',
                        icon: Icons.arrow_forward_rounded, expand: true, onPressed: () => openSampleResult(context, replace: true)),
                    const SizedBox(height: 4),
                    TextButton(onPressed: () => Navigator.of(context).pop(), child: const Text('Start checking')),
                  ])
                : Column(children: [
                    PillButton('Next', icon: Icons.arrow_forward_rounded, expand: true, onPressed: _next),
                    const SizedBox(height: 52), // same height as the last page's buttons
                  ]),
          ),
        ]),
      ),
    );
  }
}

class _PageBody extends StatelessWidget {
  final _Page page;
  final int step;
  const _PageBody(this.page, {required this.step});

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    return Semantics(
      label: 'Step $step of ${_pages.length}',
      child: SingleChildScrollView(
        padding: const EdgeInsets.symmetric(horizontal: T.gutter + 8),
        child: Column(children: [
          const SizedBox(height: T.s3),
          GlassArt(page.icon, size: 160),
          const SizedBox(height: T.s4),
          Text(page.title, textAlign: TextAlign.center, style: t.headlineSmall?.copyWith(color: T.cream50)),
          const SizedBox(height: T.s2),
          Text(page.body, textAlign: TextAlign.center, style: t.bodyLarge),
          if (page.note != null) ...[
            const SizedBox(height: T.s3),
            GlassCard(
              padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
              radius: T.rSmall,
              child: Row(children: [
                const Icon(Icons.lightbulb_outline_rounded, size: 18, color: T.coral400),
                const SizedBox(width: 10),
                Expanded(child: Text(page.note!, style: const TextStyle(color: T.cream200, fontSize: 14, height: 1.35))),
              ]),
            ),
          ],
        ]),
      ),
    );
  }
}

class _Dots extends StatelessWidget {
  final int count, index;
  const _Dots({required this.count, required this.index});
  @override
  Widget build(BuildContext context) => ExcludeSemantics(
        child: Row(mainAxisAlignment: MainAxisAlignment.center, children: [
          for (var i = 0; i < count; i++)
            AnimatedContainer(
              duration: T.micro,
              margin: const EdgeInsets.symmetric(horizontal: 4),
              width: i == index ? 22 : 8,
              height: 8,
              decoration: BoxDecoration(
                color: i == index ? T.coral500 : T.glassRaised,
                borderRadius: BorderRadius.circular(T.rPill),
              ),
            ),
        ]),
      );
}

// ─── Check tab: for someone who hasn't checked anything yet ───────────

class FirstCheckGuide extends StatelessWidget {
  const FirstCheckGuide({super.key});

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    return GlassCard(
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        const Text('NEW HERE?', style: TextStyle(color: T.label, fontSize: 12, fontWeight: FontWeight.w700, letterSpacing: 1.4)),
        const SizedBox(height: 10),
        Text('See what a check looks like', style: t.titleMedium?.copyWith(color: T.cream50)),
        const SizedBox(height: 6),
        Text('Open a sample made from real reviews. It doesn\'t use a free check.', style: t.bodyMedium),
        const SizedBox(height: T.s2),
        Wrap(spacing: 4, crossAxisAlignment: WrapCrossAlignment.center, children: [
          PillButton.secondary('See a sample result', icon: Icons.arrow_forward_rounded, onPressed: () => openSampleResult(context)),
          TextButton(onPressed: () => showIntro(context), child: const Text('How HTH works')),
        ]),
        const SizedBox(height: 10),
        const Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Icon(Icons.lightbulb_outline_rounded, size: 16, color: T.coral400),
          SizedBox(width: 8),
          Expanded(
            child: Text("Can't see HTH when you tap Share in a shopping app? Tap More, then pin HTH.",
                style: TextStyle(color: T.label, fontSize: 13, height: 1.35)),
          ),
        ]),
      ]),
    );
  }
}

// ─── The first result: what to look at ────────────────────────────────

class FirstResultTips extends StatefulWidget {
  /// Whether the result has an "Ask about this product" card.
  final bool ask;
  const FirstResultTips({super.key, required this.ask});
  @override
  State<FirstResultTips> createState() => _FirstResultTipsState();
}

class _FirstResultTipsState extends State<FirstResultTips> {
  bool _show = false;

  @override
  void initState() {
    super.initState();
    FirstRun.takeResultTips().then((v) {
      if (mounted && v) setState(() => _show = true);
    });
  }

  @override
  Widget build(BuildContext context) {
    final tips = [
      (Icons.verified_rounded, 'The answer is at the top', 'Good buy, Buy with caution or Avoid, from what buyers wrote, not just the stars.'),
      (Icons.touch_app_rounded, 'Tap a card for more', 'Open "Why this verdict?" at the bottom for the reasons and real buyer quotes.'),
      if (widget.ask) (Icons.forum_rounded, 'Ask your own question', 'Like "Does it run small?". The answer comes from these reviews.'),
    ];
    return AnimatedSize(
      duration: T.transition,
      curve: T.enter,
      child: !_show
          ? const SizedBox(width: double.infinity)
          : Padding(
              padding: const EdgeInsets.only(bottom: T.s2),
              child: GlassCard(
                tint: T.coralSoft,
                padding: const EdgeInsets.fromLTRB(18, 16, 18, 8),
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  const Text('YOUR FIRST RESULT',
                      style: TextStyle(color: T.label, fontSize: 12, fontWeight: FontWeight.w700, letterSpacing: 1.4)),
                  const SizedBox(height: 12),
                  for (final (icon, title, body) in tips)
                    Padding(
                      padding: const EdgeInsets.only(bottom: 12),
                      child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
                        Icon(icon, size: 20, color: T.coral400),
                        const SizedBox(width: 12),
                        Expanded(
                          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                            Text(title, style: const TextStyle(color: T.cream50, fontWeight: FontWeight.w700, fontSize: 15)),
                            const SizedBox(height: 2),
                            Text(body, style: const TextStyle(color: T.cream200, fontSize: 13.5, height: 1.35)),
                          ]),
                        ),
                      ]),
                    ),
                  Align(
                    alignment: Alignment.centerRight,
                    child: TextButton(onPressed: () => setState(() => _show = false), child: const Text('Got it')),
                  ),
                ]),
              ),
            ),
    );
  }
}
