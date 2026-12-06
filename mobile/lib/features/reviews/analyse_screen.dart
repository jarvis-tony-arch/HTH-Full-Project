import 'package:flutter/material.dart';
import 'package:webview_flutter/webview_flutter.dart';
import 'package:provider/provider.dart';
import '../../design/background.dart';
import '../../design/glass.dart';
import '../../design/haptics.dart';
import '../../design/tokens.dart';
import '../account/account_screen.dart';
import '../account/account_store.dart';
import '../account/free_checks.dart';
import 'history_store.dart';
import 'rtheme.dart';
import 'analysis_job.dart';
import 'background_checks.dart';
import 'shop_orbit.dart';
import 'verdict_hero.dart' show verdictRingHeroTag;
import 'wait_view.dart';
import 'watch_runner.dart';
import 'collector.dart';
import 'cross_platform.dart';
import 'link_parser.dart';
import 'models.dart';
import 'page_reader.dart';
import 'result_screen.dart';

/// Share → this screen: progress while the phone reads reviews, then the result.
class AnalyseScreen extends StatefulWidget {
  final String sharedText;
  const AnalyseScreen({super.key, required this.sharedText});
  @override
  State<AnalyseScreen> createState() => _AnalyseScreenState();
}

class _AnalyseScreenState extends State<AnalyseScreen> {
  late final AnalysisJob job = _makeJob();
  bool _toldUsedUp = false;

  AnalysisJob _makeJob() {
    final account = context.read<AccountStore>();
    final free = context.read<FreeChecks>();
    return AnalysisJob(
      widget.sharedText,
      mayCheck: (key) => account.signedIn || free.allows(key),
      onResult: (key, res) => free.noteResult(key, res, signedIn: account.signedIn),
    );
  }

  /// Free checks used up: sign in, then carry on with this same product.
  Future<void> _signIn() async {
    await Navigator.of(context).push(reviewRoute(const AccountScreen()));
    if (!mounted || !context.read<AccountStore>().signedIn) return;
    if (job.total > 0) {
      job.retryAnalysis(); // reviews are already read; just analyse them
    } else {
      Navigator.of(context).pushReplacement(reviewRoute(AnalyseScreen(sharedText: widget.sharedText)));
    }
  }
  final Map<PageReader, GlobalKey> _keys = {};
  bool _opened = false;
  bool _inBackground = false;

  @override
  void initState() {
    super.initState();
    job.addListener(_onJob);
    job.start();
  }

  void _onJob() {
    if (!mounted) return;
    if (job.stage == JobStage.done && !_opened && job.analysis != null) {
      _opened = true;
      final result = job.analysis!;
      final l = job.link;
      context.read<HistoryStore>().add(SavedAnalysis(
            id: '${l?.platform.name}_${l?.productId}',
            savedAt: DateTime.now(),
            result: result,
          ));
      Navigator.of(context).pushReplacement(reviewRoute(ResultScreen(result: result)));
      return;
    }
    if (job.needsSignIn && !_toldUsedUp) {
      _toldUsedUp = true;
      context.read<FreeChecks>().usedUp();
    }
    setState(() {});
  }

  @override
  void dispose() {
    job.removeListener(_onJob);
    if (!_inBackground) job.dispose();
    super.dispose();
  }

  /// Keep checking after this screen closes; a notification brings the result.
  Future<void> _notifyWhenReady() async {
    Haptic.confirm();
    final history = context.read<HistoryStore>();
    final nav = Navigator.of(context);
    final messenger = ScaffoldMessenger.of(context);
    final allowed = await WatchNotifier.askPermission();
    if (!mounted) return;
    _inBackground = true;
    BackgroundChecks.adopt(job, history);
    nav.maybePop();
    messenger.showSnackBar(SnackBar(
      content: Text(allowed
          ? "Still checking. We'll notify you when the verdict is ready."
          : "Still checking. Notifications are off, so the result will appear in History."),
    ));
  }

  Widget _webView(PageReader r) => KeyedSubtree(
        key: _keys.putIfAbsent(r, GlobalKey.new),
        child: WebViewWidget(controller: r.controller),
      );

  @override
  Widget build(BuildContext context) {
    final handoff = job.handoffs.isEmpty ? null : job.handoffs.first;
    return PopScope(
      canPop: handoff == null,
      onPopInvokedWithResult: (didPop, _) {
        if (!didPop) handoff?.skip();
      },
      child: Scaffold(
        // The body runs behind the app bar so the cover's background lines up
        // with the shared one exactly.
        extendBodyBehindAppBar: true,
        appBar: AppBar(title: Text(handoff == null ? 'Checking reviews' : handoff.source.link.platform.label)),
        body: SafeArea(
          top: false,
          child: Stack(children: [
            // Web views stay in the tree, hidden under the progress screen, so
            // pages keep loading. The one that needs the user is brought up.
            for (final r in job.allReaders)
              if (r != handoff?.reader) Positioned.fill(child: _webView(r)),
            Positioned.fill(
              child: handoff == null
                  ? AnimatedBackground(child: _progress(context))
                  : _handoffView(context, handoff),
            ),
          ]),
        ),
      ),
    );
  }

  Widget _handoffView(BuildContext context, Handoff h) {
    final signIn = h.reason.contains('signin') || h.reason.contains('login');
    final shop = h.source.link.platform.label;
    return ColoredBox(
      color: T.navy900,
      child: Column(children: [
        SizedBox(height: MediaQuery.paddingOf(context).top + kToolbarHeight),
        Container(
          width: double.infinity,
          color: RC.caution.withValues(alpha: 0.14),
          padding: const EdgeInsets.fromLTRB(16, 12, 8, 12),
          child: Row(children: [
            const Icon(Icons.info_outline_rounded, color: RC.caution),
            const SizedBox(width: 10),
            Expanded(
              child: Text(
                signIn
                    ? '$shop asks you to sign in to show all reviews. Sign in yourself, or skip and we\'ll use the reviews we already have.'
                    : '$shop wants to check you\'re a person. Please complete it yourself, or skip.',
                style: Theme.of(context).textTheme.bodyMedium,
              ),
            ),
            TextButton(onPressed: h.skip, child: const Text('Skip')),
          ]),
        ),
        Expanded(child: _webView(h.reader)),
      ]),
    );
  }

  Widget _progress(BuildContext context) {
    final t = Theme.of(context).textTheme;
    if (job.stage == JobStage.failed) {
      if (job.needsSignIn) {
        return Padding(padding: const EdgeInsets.all(24), child: SignInToContinue(onSignIn: _signIn));
      }
      if (job.problem != null) {
        return Padding(padding: const EdgeInsets.all(24), child: UnsupportedLink(message: job.problem!));
      }
      return Padding(
        padding: const EdgeInsets.all(24),
        child: Column(mainAxisAlignment: MainAxisAlignment.center, children: [
          const GlassArt(Icons.cloud_off_rounded),
          const SizedBox(height: 16),
          Text(job.analysisError ?? 'Something went wrong.', textAlign: TextAlign.center, style: t.titleMedium),
          const SizedBox(height: 24),
          FilledButton(onPressed: job.retryAnalysis, child: const Text('Try again')),
        ]),
      );
    }
    final meta = job.main?.meta;
    final info = describeWait(job);
    final early = job.stage == JobStage.reading || job.stage == JobStage.link;
    final reading = early && (job.sources.isEmpty ||
        job.sources.any((s) => s.state == SourceState.reading || s.state == SourceState.waiting || s.state == SourceState.needsUser));
    final searching = early && !reading;
    final current = reading ? 0 : searching ? 1 : job.stage == JobStage.analysing ? 2 : 3;
    final top = MediaQuery.paddingOf(context).top + kToolbarHeight;
    var i = 0;
    return ListView(padding: EdgeInsets.fromLTRB(T.gutter, top + T.s1, T.gutter, T.s4), children: [
      Reveal(
        index: i++,
        child: Center(
          child: Text(
            meta != null && meta.title.isNotEmpty
                ? meta.title
                : job.link != null
                    ? '${job.link!.platform.label} product'
                    : 'Opening the product link…',
            maxLines: 2,
            overflow: TextOverflow.ellipsis,
            textAlign: TextAlign.center,
            style: t.titleMedium,
          ),
        ),
      ),
      const SizedBox(height: T.s3),
      Reveal(
        index: i++,
        child: LayoutBuilder(
          builder: (context, box) => Center(
            child: ShopOrbit(
              width: box.maxWidth.clamp(260.0, 340.0),
              shops: orbitShops(job),
              // Reading is over: the orbit folds in, then the ring flies into
              // the result's score ring.
              collapse: job.stage == JobStage.analysing || job.stage == JobStage.done,
              center: Hero(tag: verdictRingHeroTag, child: WaitRing(progress: info.progress, image: meta?.image ?? '')),
            ),
          ),
        ),
      ),
      const SizedBox(height: T.s3),
      Reveal(index: i++, child: ReviewCount(total: job.total)),
      const SizedBox(height: 10),
      Reveal(
        index: i++,
        child: AnimatedSwitcher(
          duration: reduceMotion(context) ? Duration.zero : T.transition,
          switchInCurve: T.enter,
          transitionBuilder: (c, a) => FadeTransition(opacity: a, child: c),
          child: Text(info.status,
              key: ValueKey(info.status.replaceAll(RegExp(r'\d+'), '#')),
              textAlign: TextAlign.center,
              style: t.titleMedium?.copyWith(color: T.cream200, fontWeight: FontWeight.w600)),
        ),
      ),
      const SizedBox(height: 12),
      OrbitDoneRow(shops: orbitShops(job)),
      const SizedBox(height: T.s2),
      Reveal(index: i++, child: SnippetTicker(snippets: waitSnippets(job))),
      const SizedBox(height: T.s2),
      Reveal(
        index: i++,
        child: FeatureStrip(
          active: current,
          progress: info.progress,
          items: const [
            StripItem(Icons.menu_book_rounded, 'Read', 'reviews'),
            StripItem(Icons.storefront_rounded, 'Other', 'shops'),
            StripItem(Icons.forum_rounded, 'What buyers', 'say'),
            StripItem(Icons.verified_rounded, 'Genuine', 'check'),
          ],
        ),
      ),
      if (job.stage != JobStage.done) ...[
        const SizedBox(height: T.s2),
        Center(
          child: TextButton.icon(
            onPressed: _notifyWhenReady,
            icon: const Icon(Icons.notifications_active_rounded, size: 20),
            label: const Text("Notify me when it's ready"),
          ),
        ),
      ],
      if (job.questions.isNotEmpty) ...[
        const SizedBox(height: T.s3),
        for (final q in job.questions)
          Padding(
            padding: const EdgeInsets.only(bottom: 12),
            child: Reveal.fromRight(child: _SameProductCard(m: q, onAnswer: (v) => job.answer(q, v))),
          ),
      ],
      if (job.sources.isNotEmpty || job.shopSearch.isNotEmpty) ...[
        const SizedBox(height: T.s3),
        const SectionTitle('Shops'),
        Reveal.fromRight(
          index: i++,
          child: GlassCard(
            padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 10),
            child: Column(children: [
              for (final s in job.sources) _SourceRow(s),
              for (final e in job.shopSearch.entries)
                if (!job.sources.any((s) => s.platform == e.key))
                  _SearchRow(platform: e.key, state: e.value, matched: job.matches.any((m) => m.listing.platform == e.key && m.confirmed)),
            ]),
          ),
        ),
      ],
      if (job.total < minReviews && job.stage == JobStage.analysing)
        Padding(
          padding: const EdgeInsets.only(top: 12),
          child: Text('Only ${job.total} reviews so far. The result will say if that is too few to judge.', style: t.bodyMedium),
        ),
    ]);
  }
}

class _SourceRow extends StatelessWidget {
  final SourceReviews s;
  const _SourceRow(this.s);
  @override
  Widget build(BuildContext context) {
    final (icon, color) = switch (s.state) {
      SourceState.done => (Icons.check_circle_rounded, RC.good),
      SourceState.failed => (Icons.error_outline_rounded, RC.bad),
      SourceState.skipped || SourceState.needsUser => (Icons.lock_outline_rounded, RC.caution),
      _ => (Icons.more_horiz_rounded, RC.of(context).muted),
    };
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 6),
      child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Icon(icon, color: color),
        const SizedBox(width: 10),
        Expanded(
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text('${s.link.platform.label} · ${s.reviews.length} reviews', style: const TextStyle(fontWeight: FontWeight.w700)),
            if (s.note.isNotEmpty) Text(s.note, style: TextStyle(color: RC.of(context).muted)),
          ]),
        ),
      ]),
    );
  }
}

class _SearchRow extends StatelessWidget {
  final String platform;
  final ShopSearch state;
  final bool matched;
  const _SearchRow({required this.platform, required this.state, required this.matched});
  @override
  Widget build(BuildContext context) {
    final label = Platform.byName(platform)?.label ?? platform;
    final text = switch (state) {
      ShopSearch.searching => 'Looking on $label…',
      ShopSearch.found => matched ? '$label · same product found' : '$label · not the same product',
      ShopSearch.notFound => '$label · not sold there',
      ShopSearch.failed => '$label · couldn\'t check',
    };
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 6),
      child: Row(children: [
        Icon(
          state == ShopSearch.searching ? Icons.search_rounded : matched ? Icons.check_circle_rounded : Icons.remove_circle_outline_rounded,
          color: matched ? RC.good : RC.of(context).muted,
        ),
        const SizedBox(width: 10),
        Expanded(child: Text(text, style: TextStyle(color: RC.of(context).muted, fontWeight: FontWeight.w600))),
      ]),
    );
  }
}

class _SameProductCard extends StatelessWidget {
  final MatchResult m;
  final ValueChanged<bool> onAnswer;
  const _SameProductCard({required this.m, required this.onAnswer});
  @override
  Widget build(BuildContext context) {
    final l = m.listing;
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text('Is this the same product?', style: Theme.of(context).textTheme.titleMedium),
          const SizedBox(height: 10),
          Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
            if (l.image.isNotEmpty)
              ClipRRect(
                borderRadius: BorderRadius.circular(10),
                child: Image.network(l.image, width: 64, height: 64, fit: BoxFit.cover,
                    errorBuilder: (_, __, ___) => const SizedBox(width: 64, height: 64)),
              ),
            if (l.image.isNotEmpty) const SizedBox(width: 12),
            Expanded(
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text(l.title, maxLines: 3, overflow: TextOverflow.ellipsis),
                const SizedBox(height: 4),
                Text([l.platformLabel, if (l.price != null) '₹${l.price!.round()}'].join(' · '),
                    style: TextStyle(color: RC.of(context).muted)),
              ]),
            ),
          ]),
          if (m.reasons.isNotEmpty) ...[
            const SizedBox(height: 8),
            Text(m.reasons.take(3).join(' · '), style: TextStyle(color: RC.of(context).muted, fontSize: 13)),
          ],
          const SizedBox(height: 12),
          Row(children: [
            Expanded(child: OutlinedButton(onPressed: () => onAnswer(false), child: const Text('No'))),
            const SizedBox(width: 12),
            Expanded(child: FilledButton(onPressed: () => onAnswer(true), child: const Text('Yes, same'))),
          ]),
        ]),
      ),
    );
  }
}

/// Friendly "we can't read this link" card.
class UnsupportedLink extends StatelessWidget {
  final String message;
  const UnsupportedLink({super.key, required this.message});
  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    return Column(mainAxisAlignment: MainAxisAlignment.center, children: [
      const GlassArt(Icons.link_off_rounded),
      const SizedBox(height: 16),
      Text(message, textAlign: TextAlign.center, style: t.titleLarge),
      const SizedBox(height: 8),
      Text('Open the product in the Amazon, Flipkart, Myntra or AJIO app, tap Share, then choose HTH.',
              textAlign: TextAlign.center, style: t.bodyLarge?.copyWith(color: RC.of(context).muted))
          ,
      const SizedBox(height: 24),
      FilledButton(onPressed: () => Navigator.of(context).maybePop(), child: const Text('OK')),
    ]);
  }
}


/// Shown instead of checking once the free checks are used up.
class SignInToContinue extends StatelessWidget {
  final VoidCallback onSignIn;
  const SignInToContinue({super.key, required this.onSignIn});

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    return Column(mainAxisAlignment: MainAxisAlignment.center, children: [
      const GlassArt(Icons.lock_open_rounded),
      const SizedBox(height: 16),
      Text("You've used your ${FreeChecks.limit} free checks", textAlign: TextAlign.center, style: t.titleLarge),
      const SizedBox(height: 8),
      Text(
        'Sign in or create a free account to keep checking products. '
        "The products you've already checked will be saved to your account.",
        textAlign: TextAlign.center,
        style: t.bodyMedium,
      ),
      const SizedBox(height: 24),
      PillButton('Sign in or create account', icon: Icons.arrow_forward_rounded, onPressed: onSignIn),
      const SizedBox(height: 4),
      TextButton(onPressed: () => Navigator.of(context).maybePop(), child: const Text('Not now')),
    ]);
  }
}
