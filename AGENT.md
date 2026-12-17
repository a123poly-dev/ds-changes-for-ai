# Reading DS change marks (for Claude / agents)

The **DS Changes** Figma widget is a card on a DS page where the designer marks which components changed.
Marks live in the Figma file itself as shared plugin data, plus a visible Dev Mode annotation.
The card's own state is also readable on the widget node (`widgetNode.widgetSyncedState.pageChanges`),
but the shared plugin data below is the contract: read that.

## Where the data is

| What | Where | Key |
|---|---|---|
| Which pages have marks | `figma.root` shared plugin data | namespace `ds_changes`, key `index` |
| Marks for one page | the page's shared plugin data | namespace `ds_changes`, key `page` |
| Visible mark on the layer | Dev Mode annotation, category **DS change** | label `DS change: New/Changed · author · date` |

## Read everything in one `use_figma` call

```js
const index = JSON.parse(figma.root.getSharedPluginData('ds_changes', 'index') || '{"pages":[]}');
const result = [];
for (const entry of index.pages) {
  const page = await figma.getNodeByIdAsync(entry.pageId);
  if (!page) continue;
  const data = JSON.parse(page.getSharedPluginData('ds_changes', 'page') || 'null');
  if (data) result.push(data);
}
return result;
```

## Shape of one page's data

```json
{
  "schemaVersion": 1,
  "pageId": "292:6",
  "pageName": "↳ Navigation",
  "updatedAt": "2026-12-03T17:09:00.000Z",
  "updatedBy": "Polina",
  "note": "Free text from the designer. Read it first.",
  "changes": [
    { "key": "293:131", "nodeId": "293:131", "name": "Sidebar", "kind": "component",
      "status": "changed", "markedAt": "…", "markedBy": "Polina" },
    { "key": "text:1733245740000", "nodeId": null, "name": "Tokens: radius", "kind": "other",
      "status": "new", "markedAt": "…", "markedBy": "Polina" }
  ],
  "addedItems": []
}
```

- `status: "new"`: the component does not exist in code yet. Build it.
- `status: "changed"`: it exists in code. Diff the Figma node against the code and update the code.
- `nodeId: null`: the designer typed a name with no layer. Use the note and name to find it.
- `kind: "other"`: a spec or doc frame (for example `Spec / Navigation`). Read it for the change details.

## Workflow

1. Read all marks (snippet above).
2. For each change with a `nodeId`, call `get_design_context` on that node and update the DS code.
3. Report what was changed in code, per component.
4. Do **not** clear the marks yourself. The designer clicks **Clear all checks** after reviewing.
