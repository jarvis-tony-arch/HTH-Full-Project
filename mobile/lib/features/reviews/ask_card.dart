import 'package:flutter/material.dart';

import '../../design/glass.dart';
import '../../design/haptics.dart';
import '../../design/tokens.dart';
import 'link_parser.dart';
import 'review_api.dart';
import 'rtheme.dart';

typedef AskFn = Future<Map<String, dynamic>?> Function(String question, List corpus, String category);

/// "Ask about this product". Answers come from the server's review_qa.py:
/// counts and buyers' own words only, and "too few buyers mention this"
/// rather than a guess.
class AskCard extends StatefulWidget {
  final Map<String, dynamic> result;

  /// Swapped in tests; the app uses the server.
  final AskFn ask;
  const AskCard({super.key, required this.result, this.ask = ReviewApi.ask});

  /// Results saved before this feature have no reviews to ask about.
  static bool shows(Map<String, dynamic> result) => ((result['corpus'] as List?) ?? const []).isNotEmpty;

  /// Starter questions: the details buyers of this product talk about most.
  static List<String> starters(Map<String, dynamic> result) {
    final rows = <Map>[
      ...((result['details'] as List?) ?? const []).whereType<Map>(),
      ...(((result['aspects'] as Map?) ?? const {}).values.whereType<Map>()),
    ]..sort((a, b) => ((b['mentions'] as num?) ?? 0).compareTo((a['mentions'] as num?) ?? 0));
    final seen = <String>{};
    final out = <String>[];
    for (final r in rows) {
      final label = '${r['label'] ?? ''}'.toLowerCase();
      if (label.isEmpty || ((r['mentions'] as num?) ?? 0) < 3 || !seen.add(label)) continue;
      out.add('How is the $label?');
      if (out.length == 4) break;
    }
    return out;
  }

  @override
  State<AskCard> createState() => _AskCardState();
}

class _AskCardState extends State<AskCard> {
  final _text = TextEditingController();
  final _focus = FocusNode();
  Map<String, dynamic>? _answer;
  String? _error;
  bool _busy = false;

  @override
  void dispose() {
    _text.dispose();
    _focus.dispose();
    super.dispose();
  }

  Future<void> _submit([String? q]) async {
    final question = (q ?? _text.text).trim();
    if (question.isEmpty || _busy) return;
    Haptic.tap();
    _text.text = question;
    _focus.unfocus();
    setState(() {
      _busy = true;
      _error = null;
    });
    final r = widget.result;
    final a = await widget.ask(question, (r['corpus'] as List?) ?? const [], '${(r['category'] as Map?)?['key'] ?? 'general'}');
    if (!mounted) return;
    setState(() {
      _busy = false;
      _answer = a;
      _error = a == null ? "Couldn't reach HTH's server. Check your internet and try again." : null;
    });
  }

  @override
  Widget build(BuildContext context) {
    final c = RC.of(context);
    final t = Theme.of(context).textTheme;
    final starters = AskCard.starters(widget.result);
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(18),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          const CardTitle(Icons.question_answer_rounded, 'Ask about this product'),
          const SizedBox(height: 2),
          Text('Answered from the reviews HTH read, with buyers’ own words', style: t.bodyMedium?.copyWith(color: c.muted)),
          const SizedBox(height: 12),
          TextField(
            controller: _text,
            focusNode: _focus,
            maxLength: 200,
            textInputAction: TextInputAction.search,
            onSubmitted: _submit,
            decoration: InputDecoration(
              hintText: 'e.g. Does it heat up?',
              counterText: '',
              suffixIcon: IconButton(
                tooltip: 'Ask',
                onPressed: _busy ? null : _submit,
                icon: _busy
                    ? const SizedBox(width: 18, height: 18, child: CircularProgressIndicator(strokeWidth: 2))
                    : const Icon(Icons.arrow_upward_rounded),
              ),
            ),
          ),
          if (starters.isNotEmpty) ...[
            const SizedBox(height: 10),
            Wrap(spacing: 8, runSpacing: 8, children: [
              for (final s in starters)
                PressScale(child: ActionChip(label: Text(s), onPressed: _busy ? null : () => _submit(s))),
            ]),
          ],
          if (_error != null) ...[
            const SizedBox(height: 12),
            Text(_error!, style: const TextStyle(color: RC.bad)),
          ],
          if (_busy) ...[
            const SizedBox(height: 16),
            const GlassSkeleton(lines: [0.45, 0.95, 0.8, 0.6]),
          ] else if (_answer != null) ...[
            const SizedBox(height: 16),
            AskAnswer(answer: _answer!),
          ],
        ]),
      ),
    );
  }
}

/// One answer: headline, the counted sentence, numbers buyers give, and the
/// reviews behind it.
class AskAnswer extends StatelessWidget {
  final Map<String, dynamic> answer;
  const AskAnswer({super.key, required this.answer});

  @override
  Widget build(BuildContext context) {
    final c = RC.of(context);
    final a = answer;
    final share = (a['positive_share'] as num?)?.toDouble();
    final color = share == null ? c.ink : share >= 0.6 ? RC.good : share > 0.4 ? RC.caution : RC.bad;
    final quotes = (a['quotes'] as Map?) ?? const {};
    List<Map> list(String k) => ((quotes[k] as List?) ?? const []).whereType<Map>().toList();
    final figures = (a['figures'] as Map?)?['text'] as String?;
    final sizing = (a['sizing'] as Map?)?['text'] as String?;
    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: const Color(0x0FFFFFFF),
        borderRadius: BorderRadius.circular(T.rSmall),
        border: Border.all(color: T.glassBorder),
      ),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Text('${a['headline']}', style: TextStyle(color: color, fontWeight: FontWeight.w800, fontSize: 17)),
        const SizedBox(height: 6),
        Text('${a['answer']}', style: TextStyle(color: c.ink, height: 1.4)),
        if (share != null) ...[
          const SizedBox(height: 10),
          ClipRRect(
            borderRadius: BorderRadius.circular(99),
            child: LinearProgressIndicator(value: share, minHeight: 7, color: RC.good, backgroundColor: RC.bad.withValues(alpha: 0.55)),
          ),
        ],
        for (final line in [figures, sizing, a['note'] as String?])
          if (line != null && line.isNotEmpty) ...[
            const SizedBox(height: 8),
            Text(line, style: TextStyle(color: c.ink, fontWeight: FontWeight.w600)),
          ],
        _quotes(context, 'Praise', list('positive')),
        _quotes(context, 'Complaints', list('negative')),
        _quotes(context, 'What they wrote', list('all')),
        if (((a['suggestions'] as List?) ?? const []).isNotEmpty && a['status'] != 'answer') ...[
          const SizedBox(height: 10),
          Text('Buyers do talk about: ${(a['suggestions'] as List).join(', ')}', style: TextStyle(color: c.muted)),
        ],
        const SizedBox(height: 10),
        Text('${a['basis'] ?? ''}', style: TextStyle(color: c.muted, fontSize: 12)),
      ]),
    );
  }

  Widget _quotes(BuildContext context, String title, List<Map> qs) {
    if (qs.isEmpty) return const SizedBox.shrink();
    final c = RC.of(context);
    return Padding(
      padding: const EdgeInsets.only(top: 12),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Text(title, style: const TextStyle(fontWeight: FontWeight.w800)),
        const SizedBox(height: 6),
        for (final q in qs.take(3))
          Padding(
            padding: const EdgeInsets.only(bottom: 8),
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text('“${q['text']}”', style: TextStyle(color: c.ink, height: 1.4)),
              Text(
                [
                  if (q['rating'] != null) '${(q['rating'] as num).round()}★',
                  Platform.byName(q['platform'] as String?)?.label ?? '',
                ].where((x) => x.isNotEmpty).join(' · '),
                style: TextStyle(color: c.muted, fontSize: 13, fontWeight: FontWeight.w600),
              ),
            ]),
          ),
      ]),
    );
  }
}
