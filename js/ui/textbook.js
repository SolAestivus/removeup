// The 1912 preparatory-school textbook that stands between the players. It is pure decoration plus
// `count` dotted circles marking where the opponent's hidden candies sit. They never change.

import { h } from './dom.js';

export function textbookEl(book, count) {
  const circles = [];
  for (let i = 0; i < count; i++) circles.push(h('div', { class: 'ghost-row' }, h('div', { class: 'ghost-circle' })));
  return h(
    'div',
    {
      class: 'book',
      dataset: { book: book.id },
      style: { '--cloth': book.cloth, '--spine': book.spine },
      role: 'img',
      'aria-label': `A ${book.id} textbook standing upright, hiding the opponent's candies`,
    },
    h('div', { class: 'book-spine' }),
    h('div', { class: 'book-pages' }),
    h(
      'div',
      { class: 'book-cover' },
      h(
        'div',
        { class: 'book-frame' },
        h(
          'div',
          { class: 'book-title' },
          h('div', { class: 'book-name' }, book.title),
          h('div', { class: 'book-sub' }, book.sub),
        ),
        h('div', { class: 'book-body' }, circles),
      ),
    ),
  );
}
