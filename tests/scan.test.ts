import { describe, expect, it } from 'vitest';
import { scanTopLevel } from '../src/shared/scan';
import { replaceOwnAnnotation } from '../src/shared/annotations';

describe('scanTopLevel', () => {
  it('scanTopLevel_componentsAndFrames_splitsByKind', () => {
    const result = scanTopLevel([
      { id: '1', name: 'Logo', type: 'COMPONENT' },
      { id: '2', name: 'Nav item', type: 'COMPONENT_SET' },
      { id: '3', name: 'Spec / Navigation', type: 'FRAME' },
      { id: '4', name: 'Loose text', type: 'TEXT' },
    ]);

    expect(result.map((item) => [item.name, item.kind])).toEqual([
      ['Logo', 'component'],
      ['Nav item', 'component'],
      ['Spec / Navigation', 'other'],
    ]);
  });

  it('scanTopLevel_section_listsItsChildrenNotTheSection', () => {
    const result = scanTopLevel([
      {
        id: 's',
        name: 'Section',
        type: 'SECTION',
        children: [{ id: '5', name: 'Badge', type: 'COMPONENT_SET' }],
      },
    ]);

    expect(result).toEqual([{ key: '5', nodeId: '5', name: 'Badge', kind: 'component' }]);
  });
});

describe('replaceOwnAnnotation', () => {
  const human = { label: 'Spacing note', categoryId: 'other' };
  const oldOwn = { labelMarkdown: 'old', categoryId: 'ds' };

  it('replaceOwnAnnotation_newMark_replacesOwnKeepsOthers', () => {
    const result = replaceOwnAnnotation([human, oldOwn], 'ds', { labelMarkdown: 'new', categoryId: 'ds' });

    expect(result).toEqual([human, { labelMarkdown: 'new', categoryId: 'ds' }]);
  });

  it('replaceOwnAnnotation_null_removesOnlyOwn', () => {
    const result = replaceOwnAnnotation([human, oldOwn], 'ds', null);

    expect(result).toEqual([human]);
  });
});
