import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:hth_support/features/reviews/analysis_job.dart';
import 'package:hth_support/features/reviews/background_checks.dart';
import 'package:hth_support/features/reviews/history_store.dart';
import 'package:hth_support/features/reviews/link_parser.dart';
import 'package:hth_support/features/reviews/models.dart';
import 'package:hth_support/features/reviews/rtheme.dart';
import 'package:hth_support/features/reviews/wait_view.dart';

final _link = identify(Uri.parse('https://www.flipkart.com/x/p/itm1?pid=ACCHGG7NBBMK5GGJ'))!;

Review _r(String text, {double stars = 5, String sample = ''}) =>
    Review(platform: 'flipkart', text: text, rating: stars, sample: sample);

AnalysisJob _job({JobStage stage = JobStage.reading, int reviews = 0, SourceState state = SourceState.reading}) {
  final job = AnalysisJob('https://www.flipkart.com/x/p/itm1?pid=ACCHGG7NBBMK5GGJ')
    ..stage = stage
    ..link = _link;
  final s = SourceReviews(_link)..state = state;
  s.addAll([for (var i = 0; i < reviews; i++) _r('Good sound and battery, review number $i of many')]);
  job.sources.add(s);
  return job;
}

void main() {
  setUpAll(() => GoogleFonts.config.allowRuntimeFetching = false);
  setUp(() => SharedPreferences.setMockInitialValues({}));

  group('where the check is', () {
    test('reading names the shop and its count, and progress grows with reviews', () {
      final few = describeWait(_job(reviews: 10));
      final many = describeWait(_job(reviews: 80));
      expect(few.status, 'Reading Flipkart · 10 reviews so far');
      expect(many.progress, greaterThan(few.progress));
      expect(many.progress, lessThan(0.64)); // reading never claims to be done
    });

    test('searching other shops', () {
      final job = _job(reviews: 40, state: SourceState.done)..shopSearch['amazon'] = ShopSearch.searching;
      expect(describeWait(job).status, 'Looking for it on Amazon…');
    });

    test('analysing and opening', () {
      expect(describeWait(_job(stage: JobStage.analysing)).status, "Checking what buyers say and if it's genuine…");
      expect(describeWait(_job(stage: JobStage.link)).progress, lessThan(0.1));
    });
  });

  test('snippets: readable lengths, newest, never the 1-3 star pass', () {
    final job = _job();
    job.sources.first.addAll([
      _r('ok'),
      _r('Battery easily lasts two days with normal use'),
      _r('Stopped working after a week, very disappointed', stars: 1, sample: 'critical'),
      _r('x' * 300),
    ]);
    expect(waitSnippets(job).map((r) => r.text), ['Battery easily lasts two days with normal use']);
  });

  testWidgets('ring, count and snippet render; the snippet changes over time', (tester) async {
    final snippets = [_r('Battery easily lasts two days with normal use'), _r('Sound is clear and the bass is punchy')];
    await tester.pumpWidget(MaterialApp(
      theme: glassTheme(),
      home: Scaffold(
        body: Column(children: [
          const WaitRing(progress: 0.4, image: ''),
          const ReviewCount(total: 42),
          SnippetTicker(snippets: snippets),
        ]),
      ),
    ));
    await tester.pump(const Duration(seconds: 1));
    expect(find.text('42'), findsOneWidget);
    expect(find.text('“Sound is clear and the bass is punchy”'), findsOneWidget);
    await tester.pump(const Duration(milliseconds: 3300));
    await tester.pump(const Duration(milliseconds: 600));
    expect(find.text('“Battery easily lasts two days with normal use”'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  test('a check handed to the background is saved to History when it finishes', () async {
    final history = HistoryStore();
    final job = _job(reviews: 30);
    BackgroundChecks.adopt(job, history);
    expect(BackgroundChecks.running, 1);
    job.analysis = {
      'product': {'title': 'boAt Airdopes'},
      'verdict': {'label': 'Good buy', 'sentence': 'Most buyers are happy.'},
    };
    job.stage = JobStage.done;
    // ignore: invalid_use_of_protected_member, invalid_use_of_visible_for_testing_member
    job.notifyListeners();
    await Future<void>.delayed(Duration.zero);
    expect(BackgroundChecks.running, 0);
    expect(history.items.single.id, 'flipkart_ACCHGG7NBBMK5GGJ');
    expect(history.items.single.title, 'boAt Airdopes');
  });
}
