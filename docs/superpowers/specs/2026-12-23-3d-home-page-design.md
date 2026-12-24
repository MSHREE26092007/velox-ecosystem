# 3D home page and NFC cursor: design

Date: 2026-12-23. Approved by the owner, who chose the black and emerald look.

## Intent

The home page should make founders and business owners trust Velox Connect and want the card as soon as it opens. The owner should be able to open it in front of clients as a showpiece. Today's page is flat: a headline, two buttons, six feature boxes, the member links, the Velox Gravity box and the footer.

## Design (approved)

- **Opening screen.** A 3D phone floats and slowly turns. A matte black Velox card with a glowing emerald edge glides in and touches the top of the phone. Emerald NFC waves ripple out from the contact point, light flows into the phone, and the screen wakes up showing a profile: photo, name, Save Contact, Call and WhatsApp. The scene repeats every few seconds.
  - Visitors can drag to turn the phone. On computers the scene tilts gently with the mouse.
  - The headline and the Get your Velox card button sit beside the scene, or above it on phones.
- **Scroll story.** The phone stays in view and turns while its screen shows each feature working. Each feature has a short title and one line of text:
  1. saving a contact
  2. the catalog with product photos and a WhatsApp quote
  3. a visitor's details arriving in the leads inbox
  4. a Velox Pay wallet card paying
  5. the member's own private database
  6. the founder search
- **NFC cursor on computers, across the whole site.** A small glowing emerald dot with NFC arcs that pulse in turn.
  - Over a link or button, the arcs widen, like a card entering a phone's range.
  - A click sends out a ripple and a burst of small data points.
  - Text boxes keep the normal typing cursor.
- **Touch ripple on phones and tablets.** These have no mouse arrow, so each touch sends out a small NFC ripple instead.
- **Fallbacks.** Words and buttons appear at once, and the 3D a moment later. Where 3D can't run smoothly, or the device is set to reduce motion, visitors see a still picture instead.
- **What stays the same:**
  - Shop, Directory, and Sign in (or Open dashboard)
  - the SHREE GROUPS badge
  - the member links and the policy links
  - the setup warning shown when the platform is not configured
  - the Velox Gravity box, which stays exactly as it is
- **The phone's profile.** It shows a made-up sample person until the owner's own card is ready.

## Non-goals

- How-to-make-a-card content and the card writer flow. The owner wants these later.
- Changes to any other page, except the cursor and the touch ripple.

## Anti-goals (a failure even if it works)

- A page that is slow to show its words and buttons, or that makes mid-range phones stutter or heat up.
- A cursor that is less exact than the normal arrow, or that gets in the way of typing, selecting text or clicking.
- Breaking anything listed under "What stays the same".

## Constraints

- Next.js 15 App Router, React 19 and Tailwind 3. The home page is rendered on the server for each request, because it checks who is signed in.
- The security headers do not block WebGL, and the site has no content security policy.
- The end-to-end suites check these parts of the home page:
  - the Get your Velox card link
  - that the setup warning is absent
  - the Shop and Card shop links
  - the five policy links
- Many visitors will use mid-range Android phones and iPhones on mobile data.

## Approaches

1. **three.js, written directly. This is Claude's pick, because the owner left the how to Claude.**
   - three.js is the standard library for 3D on the web, under the MIT licence.
   - It loads only on the home page, after the words and buttons show.
   - The phone and card are built from shapes in code, with no model files.
   - It gives full control over timing and quality, and it is the smallest download of the options that are truly 3D.
2. **three.js through React Three Fiber and drei.**
   - Writing the scene in React is easier.
   - It adds two more libraries and a larger download.
   - Some of drei's helpers fetch fonts and lighting files from other sites while the page runs.
3. **CSS 3D only.**
   - It is the lightest option and has the sharpest text.
   - It has no real lighting, reflections or particles, so it would not feel "very 3D".

## Claude's calls

- **Nothing loads from other sites while the page runs:** no web fonts, 3D files or lighting maps from elsewhere. Lighting and reflections are made in code.
- **The 3D pauses** when it is off screen or the tab is hidden.
- **Adaptive sharpness.** On slow devices the 3D becomes less sharp first. If the device still can't keep up, it stops and shows the still picture.
- **The still picture** is a flat phone drawn without 3D, showing the same profile screen. It is used when WebGL is missing, fails or is too slow.
- **Reduce motion:**
  - the opening scene doesn't play by itself
  - the cursor has no pulses, trail or burst, and there is no touch ripple
  - the screens still change as the visitor scrolls
- **A closing "Get your Velox card" band** goes after the scroll story.

## Left to the builder

- Exact timings, camera positions, easing and particle counts.
- Type details within the current look.
- How each feature's screen is drawn, and the small 3D touch each feature gets.
- How to test, within the existing end-to-end suites.
