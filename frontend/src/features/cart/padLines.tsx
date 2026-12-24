import type { ReactNode } from 'react';
import type { Translate } from '../../i18n';
import { HandTag } from '../../components/HandTag';
import type { CartView } from './CartProvider';
import type { PadLine } from './OrderPad';

/** The cart as lines for the pad, with any note and why a dish can't be ordered any more. */
export function padLines(
  { cart, pricing, menu }: CartView,
  t: Translate,
  controls?: (line: PadLine) => ReactNode,
): PadLine[] {
  const items = new Set(menu?.sections.flatMap((s) => s.items.map((i) => i.id)));
  return pricing.lines.map((priced) => {
    const gone = !items.has(priced.item_id);
    const line: PadLine = {
      id: priced.line_id,
      name: gone ? t('cart.goneDish') : priced.name,
      options: priced.option_names,
      quantity: priced.quantity,
      total: priced.unit_price_sen * priced.quantity,
      note: cart.lines.find((l) => l.line_id === priced.line_id)?.note,
      problem: priced.available ? undefined : gone ? (
        t('cart.gone')
      ) : (
        <>
          <HandTag word="Habis" />
          {t('cart.soldOut')}
        </>
      ),
    };
    return controls ? { ...line, controls: controls(line) } : line;
  });
}
