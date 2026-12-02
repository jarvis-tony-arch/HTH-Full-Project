import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../design/tokens.dart';
import 'link_parser.dart';
import 'rtheme.dart';

/// ₹1,29,999 (Indian digit grouping), same as the server's rupees().
String rupees(num x) {
  final n = x.round();
  var s = n.abs().toString();
  if (s.length > 3) {
    var head = s.substring(0, s.length - 3);
    final tail = s.substring(s.length - 3);
    final groups = <String>[];
    while (head.length > 2) {
      groups.insert(0, head.substring(head.length - 2));
      head = head.substring(0, head.length - 2);
    }
    if (head.isNotEmpty) groups.insert(0, head);
    s = '${groups.join(',')},$tail';
  }
  return '${n < 0 ? '-' : ''}₹$s';
}

/// "Should you buy now?" from HTH's own price history (see the server's
/// price_service.py). Shows the judgement only when there is enough history,
/// and always says what it is based on.
class PriceCard extends StatelessWidget {
  final Map<String, dynamic> price;
  const PriceCard({super.key, required this.price});

  static bool shows(Map<String, dynamic> p) => p['current'] != null && p['status'] != 'unknown';

  @override
  Widget build(BuildContext context) {
    final c = RC.of(context);
    final t = Theme.of(context).textTheme;
    final advice = price['advice'] as String?;
    final (color, icon) = switch (advice) {
      'good_time' => (RC.good, Icons.thumb_up_alt_rounded),
      'wait' => (RC.caution, Icons.hourglass_bottom_rounded),
      'fair' => (c.ink, Icons.horizontal_rule_rounded),
      _ => (c.muted, price['status'] == 'unsure' ? Icons.help_outline_rounded : Icons.timeline_rounded),
    };
    final history = ((price['history'] as List?) ?? const []).whereType<Map>().toList();
    final elsewhere = (price['elsewhere'] as Map?)?.cast<String, dynamic>();
    final shop = Platform.byName(price['platform'] as String?)?.label;
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(18),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text('Should you buy now?', style: t.titleMedium),
          const SizedBox(height: 12),
          Row(crossAxisAlignment: CrossAxisAlignment.end, children: [
            Text(rupees(price['current'] as num),
                style: TextStyle(fontSize: 30, fontWeight: FontWeight.w800, color: c.ink, height: 1)),
            const SizedBox(width: 8),
            Padding(
              padding: const EdgeInsets.only(bottom: 3),
              child: Text(shop == null ? 'today' : 'on $shop today', style: TextStyle(color: c.muted)),
            ),
          ]),
          const SizedBox(height: 12),
          Semantics(
            label: 'Price advice: ${price['headline']}',
            excludeSemantics: true,
            child: Row(children: [
              Icon(icon, color: color, size: 20),
              const SizedBox(width: 8),
              Expanded(child: Text('${price['headline']}', style: TextStyle(color: color, fontWeight: FontWeight.w800, fontSize: 16))),
            ]),
          ),
          if ('${price['detail'] ?? ''}'.isNotEmpty) ...[
            const SizedBox(height: 6),
            Text('${price['detail']}'),
          ],
          if (history.length >= 2) ...[
            const SizedBox(height: 14),
            PriceChart(points: history, height: 72),
          ],
          if (elsewhere != null) ...[
            const SizedBox(height: 14),
            FilledButton.icon(
              onPressed: () => _open(context, elsewhere['url'] as String?),
              icon: const Icon(Icons.local_offer_rounded),
              label: Text('${rupees(elsewhere['saving'] as num)} cheaper on ${elsewhere['label']}: ${rupees(elsewhere['price'] as num)}'),
            ),
          ],
          const SizedBox(height: 10),
          Text('${price['note'] ?? ''}', style: TextStyle(color: c.muted, fontSize: 12.5)),
        ]),
      ),
    );
  }

  static Future<void> _open(BuildContext context, String? url) async {
    final u = Uri.tryParse(url ?? '');
    if (u == null || !u.hasScheme) return;
    final ok = await launchUrl(u, mode: LaunchMode.externalApplication).catchError((_) => false);
    if (!ok && context.mounted) {
      ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text("Couldn't open that link")));
    }
  }
}

/// A small line of the daily prices HTH has seen, lowest marked.
class PriceChart extends StatelessWidget {
  final List<Map> points;
  final double height;
  const PriceChart({super.key, required this.points, this.height = 72});

  @override
  Widget build(BuildContext context) {
    final prices = [for (final p in points) (p['price'] as num).toDouble()];
    final lo = prices.reduce(math.min), hi = prices.reduce(math.max);
    final first = DateTime.tryParse('${points.first['date']}');
    final c = RC.of(context);
    return Semantics(
      label: 'Price history: ${points.length} days, lowest ${rupees(lo)}, highest ${rupees(hi)}',
      excludeSemantics: true,
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        SizedBox(height: height, width: double.infinity, child: CustomPaint(painter: _ChartPainter(prices))),
        const SizedBox(height: 6),
        Row(children: [
          Expanded(
            child: Text(first == null ? '' : 'Since ${first.day} ${_m[first.month - 1]}',
                style: TextStyle(color: c.muted, fontSize: 12)),
          ),
          Text('Low ${rupees(lo)} · High ${rupees(hi)}', style: TextStyle(color: c.muted, fontSize: 12, fontWeight: FontWeight.w600)),
        ]),
      ]),
    );
  }

  static const _m = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
}

class _ChartPainter extends CustomPainter {
  final List<double> prices;
  _ChartPainter(this.prices);

  @override
  void paint(Canvas canvas, Size size) {
    final lo = prices.reduce(math.min), hi = prices.reduce(math.max);
    final range = hi - lo == 0 ? 1.0 : hi - lo;
    Offset at(int i) => Offset(
          prices.length == 1 ? size.width / 2 : 6 + i * (size.width - 12) / (prices.length - 1),
          6 + (1 - (prices[i] - lo) / range) * (size.height - 12),
        );
    final line = Path()..moveTo(at(0).dx, at(0).dy);
    for (var i = 1; i < prices.length; i++) {
      line.lineTo(at(i).dx, at(i).dy);
    }
    canvas.drawPath(
        line,
        Paint()
          ..color = T.cream200
          ..style = PaintingStyle.stroke
          ..strokeWidth = 2
          ..strokeJoin = StrokeJoin.round);
    final low = prices.indexOf(lo);
    canvas.drawCircle(at(low), 4.5, Paint()..color = T.good);
    canvas.drawCircle(at(prices.length - 1), 4.5, Paint()..color = T.coral500);
  }

  @override
  bool shouldRepaint(_ChartPainter old) => old.prices != prices;
}
