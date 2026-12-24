# 3D workflows under the home page chapters: design

Date: 2026-12-24. The owner saw a video preview on a phone and a computer and approved it ("Add the workflows").

## Intent

Fill the blank space in the home page story with something that explains Velox. On a phone the bottom third of the
screen is empty under every chapter's text; on a computer most of the left half is. Under each text, a small 3D
workflow acts the chapter out from left to right.

## Goals

- Six workflows, in the look of the preview, each on a slim stage with a glowing line:
  1. One tap: the card taps, the contact flies over, the visitor's phone says "Saved".
  2. Catalogs: products leave the catalog PDF one by one and fill a quote.
  3. Leads: a visitor's details and brochure land in the leads inbox.
  4. Velox Pay: a wallet card taps the terminal, it says "Paid", a receipt comes up.
  5. Private workspace: leads, contacts, products and payments roll into a locked vault.
  6. Search: a magnifier passes along founders and stops at the owner.
- A workflow is seen from its first step: it starts when it comes into view, not before.
- The page's words, the big phone and the opening stay as they are. On a computer the text moves up to make room.
- Where 3D can't run (reduce motion, no WebGL, a slow device) each space shows a still picture of its workflow.
- A slow device gives up the workflows first and keeps the big 3D phone if it then runs smoothly.

## Non-goals

New words or chapters, sound, clicking or dragging the workflows, changes to other pages.

## Approaches

1. **One small canvas of its own, placed in the space under the text (chosen).** It scrolls with the text, draws only
   that small area, and can stop without touching the big phone.
2. Stretching the big phone's canvas over the whole screen, as the preview did. Rejected: about twice the drawing on
   every device, scenes lag behind the text while scrolling, and one slow part would take the phone down with it.
3. Small objects beside the big phone. Tried and rejected: it only fills narrow gaps.

## Constraints

- three.js only, loaded on demand after the big phone's first frame. Nothing from other sites.
- Nothing scrolls sideways; workflows never cover a text card, a link or the next section.
- Decorative: hidden from screen readers, no pointer events.
- Sample names and amounts are the ones the phone's screens already use.
