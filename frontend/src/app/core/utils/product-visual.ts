export interface ProductVisual {
  gradient: string;
  emoji: string;
}

const FALLBACK: ProductVisual = {
  gradient: 'from-slate-600 via-slate-800 to-slate-950',
  emoji: '🛍️',
};

const ELECTRONICS: ProductVisual = {
  gradient: 'from-indigo-600 via-violet-600 to-fuchsia-600',
  emoji: '🎧',
};

const BOOKS: ProductVisual = {
  gradient: 'from-amber-500 via-orange-500 to-rose-500',
  emoji: '📚',
};

const CLOTHES: ProductVisual = {
  gradient: 'from-emerald-500 via-teal-500 to-cyan-600',
  emoji: '👕',
};

const HOME: ProductVisual = {
  gradient: 'from-sky-500 via-blue-600 to-indigo-700',
  emoji: '💡',
};

function normalize(value: string | null | undefined): string {
  return (value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function categoryVisual(nameOrSlug: string | null | undefined): ProductVisual {
  const key = normalize(nameOrSlug);
  if (key.includes('eletron')) return ELECTRONICS;
  if (key.includes('livro')) return BOOKS;
  if (key.includes('roupa') || key.includes('vestu')) return CLOTHES;
  if (key.includes('casa') || key.includes('decor')) return HOME;
  return FALLBACK;
}

export function productVisual(
  productName: string | null | undefined,
  categoryName?: string | null,
): ProductVisual {
  const name = normalize(productName);

  if (name.includes('notebook') || name.includes('laptop')) {
    return { gradient: 'from-sky-500 via-blue-600 to-indigo-700', emoji: '💻' };
  }
  if (name.includes('smartphone') || name.includes('celular') || name.includes('phone')) {
    return { gradient: 'from-indigo-600 via-violet-600 to-fuchsia-600', emoji: '📱' };
  }
  if (name.includes('fone') || name.includes('headset') || name.includes('headphone')) {
    return { gradient: 'from-violet-600 via-purple-600 to-fuchsia-600', emoji: '🎧' };
  }
  if (name.includes('clean code')) {
    return { gradient: 'from-emerald-500 via-teal-500 to-cyan-600', emoji: '📗' };
  }
  if (name.includes('design patterns') || name.includes('pattern')) {
    return { gradient: 'from-amber-500 via-orange-500 to-rose-500', emoji: '📐' };
  }
  if (name.includes('camiseta') || name.includes('camisa') || name.includes('shirt')) {
    return { gradient: 'from-emerald-500 via-teal-500 to-cyan-600', emoji: '👕' };
  }
  if (name.includes('luminaria') || name.includes('lamp') || name.includes('abajur')) {
    return { gradient: 'from-amber-400 via-orange-500 to-rose-500', emoji: '💡' };
  }
  if (name.includes('livro') || name.includes('book')) {
    return BOOKS;
  }
  if (name.includes('tenis') || name.includes('sapato') || name.includes('bike')) {
    return { gradient: 'from-emerald-500 via-teal-500 to-cyan-600', emoji: '👟' };
  }
  if (name.includes('relogio') || name.includes('watch')) {
    return { gradient: 'from-slate-600 via-slate-800 to-slate-950', emoji: '⌚' };
  }
  if (name.includes('camera')) {
    return { gradient: 'from-rose-500 via-pink-600 to-fuchsia-600', emoji: '📷' };
  }
  if (name.includes('tv')) {
    return { gradient: 'from-indigo-600 via-violet-600 to-fuchsia-600', emoji: '📺' };
  }

  return categoryName ? categoryVisual(categoryName) : FALLBACK;
}
