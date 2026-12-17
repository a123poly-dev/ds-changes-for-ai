# DS Changes for AI (Figma widget)

**[Get it on Figma Community →](https://www.figma.com/community/widget/1710415672565898001/ds-changes-for-ai)**

![DS Changes: widget for helping an AI agent sync changes in a design system](assets/sticky%20note%20thumbnail.png)

A card that sits on a design system page and marks which components changed, in two clicks: tick a component.
An AI agent (for example Claude) reads the marks and updates the design system in code. See [AGENT.md](AGENT.md).

## Install

**From Figma Community:** open the [widget page](https://www.figma.com/community/widget/1710415672565898001/ds-changes-for-ai) and click **Open in…** or **Add**.
Then insert it on a DS page: **Resources (Shift+I) → Widgets → DS Changes for AI**.

**From source (for development):**

1. `npm install && npm run build`
2. In Figma desktop: **Widgets → Development → Import widget from manifest…** and pick `manifest.json`.
3. Insert it on the DS page: **Resources (Shift+I) → Widgets → Development → DS Changes**.

## Use

- **Components**: every component and component set at the top level of the page the card is on (sections are opened). Tick one to mark it. The default status is **Changed**. Click the badge to switch between **Changed** and **New**.
- **Other**: other top-level frames (specs, playgrounds). **+ Item list** adds the selected layers. With nothing selected, it asks for a name.
- **Note**: click the sticky and type. It saves when you click away. An empty sticky stays.
  To remove it, select the card and click **Remove note** in the toolbar above it.
- **↻** rescans the page and updates the date. The list also refreshes on every tick. **Clear all checks** removes the marks and keeps the note.
- Each marked layer gets a Dev Mode annotation in the **DS change** category.
- Use one card per page. Two cards on the same page would overwrite each other's data.

## For AI agents

Marks are saved in the Figma file as shared plugin data (node ID, status, author, date, note), so an agent can read every mark in one call.
[AGENT.md](AGENT.md) has the data shape, a ready `use_figma` snippet and the workflow.

## Privacy

No analytics, no tracking, no external servers. Marks and notes stay inside your Figma file.
The only network request is the current user's Figma profile photo, shown in the card header.

## Develop

- `npm run watch`: rebuild on save, then re-insert or click the widget to refresh
- `npm test`: unit tests (data model, scan, annotations, file mirroring)
- `npm run typecheck`
- Icon: `assets/icon-128.png` (source `assets/icon.svg`). Figma takes it in the publish dialog, not the manifest.
