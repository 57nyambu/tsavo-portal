import { CircleExclamationPoint } from 'lucide-react';
import type { Ref } from 'react';
import type { FieldErrors } from 'react-hook-form';
import { fieldId } from '../lib/format';

export interface ErrorItem {
  name: string;
  message: string;
}

/** Moves focus to a field, walking up the path until something on the page matches. */
export function focusField(name: string): void {
  let path = name;
  while (path) {
    const element = document.getElementById(fieldId(path));
    if (element) {
      element.scrollIntoView({ block: 'center', behavior: 'smooth' });
      element.focus({ preventScroll: true });
      return;
    }
    path = path.includes('.') ? path.slice(0, path.lastIndexOf('.')) : '';
  }
}

export function flattenErrors(errors: FieldErrors | undefined, prefix = ''): ErrorItem[] {
  const items: ErrorItem[] = [];
  for (const [key, value] of Object.entries(errors ?? {})) {
    if (!value || key === 'ref') continue;
    const name = key === 'root' ? prefix : prefix ? `${prefix}.${key}` : key;
    const leaf = value as { message?: unknown; type?: unknown };
    if (typeof leaf.message === 'string' && leaf.type !== undefined) {
      if (leaf.message) items.push({ name, message: leaf.message });
    } else if (typeof value === 'object') {
      items.push(...flattenErrors(value as FieldErrors, name));
    }
  }
  return items;
}

/** Orders items the way they appear on the page. */
export function sortByPage(items: ErrorItem[]): ErrorItem[] {
  const position = (item: ErrorItem) => {
    let path = item.name;
    while (path) {
      const element = document.getElementById(fieldId(path));
      if (element) return element;
      path = path.includes('.') ? path.slice(0, path.lastIndexOf('.')) : '';
    }
    return null;
  };
  return [...items].sort((a, b) => {
    const ea = position(a);
    const eb = position(b);
    if (!ea || !eb || ea === eb) return 0;
    return ea.compareDocumentPosition(eb) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1;
  });
}

const VISIBLE = 6;

export function ErrorSummary({ items, ref }: { items: ErrorItem[]; ref?: Ref<HTMLDivElement> }) {
  if (!items.length) return null;
  const shown = items.slice(0, VISIBLE);
  const hidden = items.length - shown.length;
  return (
    <div className="error-summary" role="alert" aria-labelledby="error-summary-title" tabIndex={-1} ref={ref}>
      <h2 id="error-summary-title">
        <CircleExclamationPoint size={20} aria-hidden />
        {items.length === 1 ? 'One answer needs attention' : `${items.length} answers need attention`}
      </h2>
      <ul>
        {shown.map((item) => (
          <li key={`${item.name}:${item.message}`}>
            <a
              href={`#${fieldId(item.name)}`}
              onClick={(event) => {
                event.preventDefault();
                focusField(item.name);
              }}
            >
              {item.message}
            </a>
          </li>
        ))}
      </ul>
      {hidden > 0 && (
        <p className="error-summary-more">
          …and {hidden} more. Each one is marked in red below.
        </p>
      )}
    </div>
  );
}
