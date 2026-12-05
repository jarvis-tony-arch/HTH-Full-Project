import 'package:flutter/material.dart';

import '../../design/tokens.dart';
import 'price_card.dart' show rupees;
import 'verdict_hero.dart' show shopLabel;

/// The product, presented: a large photo over a soft backdrop made from the
/// photo's own colours, the name, and clean chips for shop, price and rating.
///
/// The backdrop is the photo decoded at 12×12 pixels and stretched: smooth,
/// in the product's colours, and no blur filter to redraw on every frame.
class ProductHeaderCard extends StatelessWidget {
  final Map<String, dynamic> product;
  const ProductHeaderCard({super.key, required this.product});

  @override
  Widget build(BuildContext context) {
    final p = product;
    final img = '${p['image'] ?? ''}';
    final title = '${p['title'] ?? ''}'.trim().isEmpty ? 'Product' : '${p['title']}'.trim();
    final rating = p['rating'] as num?, count = p['rating_count'] as num?;
    final chips = <Widget>[
      if ('${p['platform'] ?? ''}'.isNotEmpty) _Chip(Icons.storefront_rounded, shopLabel('${p['platform']}')),
      if (p['price'] != null) _Chip(Icons.sell_rounded, rupees(p['price'] as num), strong: true),
      if (rating != null)
        _Chip(Icons.star_rounded, count != null && count > 0 ? '${rating.toStringAsFixed(1)} · ${rupees(count).substring(1)}' : rating.toStringAsFixed(1)),
    ];
    return Semantics(
      container: true,
      label: [title, if (p['price'] != null) rupees(p['price'] as num), if (rating != null) '${rating.toStringAsFixed(1)} stars'].join(', '),
      child: ExcludeSemantics(
        child: ClipRRect(
          borderRadius: BorderRadius.circular(T.rCard),
          child: Stack(children: [
            Positioned.fill(
              child: img.isEmpty
                  ? const DecoratedBox(
                      decoration: BoxDecoration(gradient: LinearGradient(colors: [T.navy700, T.navy900])))
                  : Image(
                      image: ResizeImage(NetworkImage(img), width: 12, height: 12),
                      fit: BoxFit.cover,
                      filterQuality: FilterQuality.medium,
                      errorBuilder: (_, __, ___) => const ColoredBox(color: T.navy700),
                    ),
            ),
            // Darken towards the bottom-right so text always reads.
            const Positioned.fill(
              child: DecoratedBox(
                decoration: BoxDecoration(
                  gradient: LinearGradient(
                    begin: Alignment.topLeft,
                    end: Alignment.bottomRight,
                    colors: [Color(0x800B1230), Color(0xE60B1230)],
                  ),
                ),
              ),
            ),
            Positioned.fill(
              child: DecoratedBox(
                decoration: BoxDecoration(
                  borderRadius: BorderRadius.circular(T.rCard),
                  border: Border.all(color: T.glassBorder),
                ),
              ),
            ),
            Padding(
              padding: const EdgeInsets.all(16),
              child: Row(crossAxisAlignment: CrossAxisAlignment.center, children: [
                Container(
                  width: 104,
                  height: 104,
                  padding: const EdgeInsets.all(8),
                  decoration: BoxDecoration(
                    color: Colors.white,
                    borderRadius: BorderRadius.circular(18),
                    boxShadow: const [BoxShadow(color: Color(0x59050A1E), blurRadius: 18, offset: Offset(0, 8))],
                  ),
                  child: img.isEmpty
                      ? const Icon(Icons.shopping_bag_rounded, color: T.navy700, size: 40)
                      : Image.network(img,
                          fit: BoxFit.contain,
                          errorBuilder: (_, __, ___) => const Icon(Icons.shopping_bag_rounded, color: T.navy700, size: 40)),
                ),
                const SizedBox(width: 16),
                Expanded(
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Text(title,
                        maxLines: 3,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(color: T.cream50, fontSize: 16, fontWeight: FontWeight.w700, height: 1.3)),
                    if (chips.isNotEmpty) ...[
                      const SizedBox(height: 12),
                      Wrap(spacing: 6, runSpacing: 6, children: chips),
                    ],
                  ]),
                ),
              ]),
            ),
          ]),
        ),
      ),
    );
  }
}

class _Chip extends StatelessWidget {
  final IconData icon;
  final String text;
  final bool strong;
  const _Chip(this.icon, this.text, {this.strong = false});
  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
      decoration: BoxDecoration(
        color: strong ? T.coralSoft : const Color(0x1FFFFFFF),
        borderRadius: BorderRadius.circular(T.rPill),
        border: Border.all(color: strong ? const Color(0x55FF8A77) : T.glassBorder),
      ),
      child: Row(mainAxisSize: MainAxisSize.min, children: [
        Icon(icon, size: 14, color: strong ? T.coral400 : T.cream200),
        const SizedBox(width: 5),
        Text(text,
            style: TextStyle(color: strong ? T.cream50 : T.cream200, fontSize: 13, fontWeight: strong ? FontWeight.w700 : FontWeight.w600)),
      ]),
    );
  }
}
