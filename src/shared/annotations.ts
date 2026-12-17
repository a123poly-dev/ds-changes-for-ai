export interface AnnotationLike {
  label?: string;
  labelMarkdown?: string;
  categoryId?: string;
  properties?: ReadonlyArray<{ type: string }>;
}

// Replaces only the plugin's own annotation on a node; annotations written by people stay.
export function replaceOwnAnnotation<T extends AnnotationLike>(
  existing: readonly T[],
  categoryId: string,
  own: T | null,
): T[] {
  const kept = existing.filter((annotation) => annotation.categoryId !== categoryId);
  return own ? [...kept, own] : kept;
}
