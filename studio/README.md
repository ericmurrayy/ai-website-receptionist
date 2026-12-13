# OneMode Website Assistant

Open **Website Assistant.html** in a browser, or open [the source editor](index.html) from the checkout. The portable file includes fonts, icons, editor and chat code. It works offline.

## Customize your first widget

1. Select **Summit Plumbing** at the top of the sidebar. Choose **New assistant** to start with blank business facts, or duplicate the fictional sample. The phone layout puts the sidebar under the menu button.
2. Enter your public services, towns, hours, phone and pricing policy in **Business info**. Replace all sample information. Use the wording visitors should see.
3. Set your display name, avatar, color, theme, placement, opening behavior and branding in **Appearance**. The widget always identifies itself as an automated assistant.
4. Edit the welcome and fallback messages. **Quick replies** map up to six shortcuts to business facts, questions, the booking page or the callback form. **Knowledge base** accepts exact questions and comma-separated keyword phrases.
5. Try an exact question, a different phrasing and a question you have no answer for. Reset the conversation and check the phone layout. Only use fictional details in the callback preview.
6. Use **Import & export** to save a JSON backup. Browser storage belongs to this browser and location. Moving the file, opening it in another browser or clearing site data can leave you without your settings. Import creates a separate assistant.

Changes save locally. Conversation history and preview requests stay in the open page. If a second tab changes the same settings, export any unsaved edits before reloading.

## Install on a website

Select **Install widget** after you have reviewed the content and have permission to install it. Paste the complete snippet before the closing `</body>` tag on a staging page. Alternatively, download the JavaScript file, upload it to your own web server and reference it with the separate script tag shown in the editor. Use one widget per page.

The snippet contains a snapshot. To update a site, export again and replace its existing snippet or JavaScript file. All included configuration is visible to visitors. Keep private notes, passwords, API keys and secret webhook tokens out of it. A site's content security policy must permit the chosen script, embedded styles and any configured callback destination.

### Publish from an owner account

Open **Settings → Connections → Website Assistant** in your own OneMode app. The [OneMode editor](https://onemode.app/website-assistant/) lets an owner save private drafts, publish changes to a single embed, and remove the published revision. It uses your current business for callback routing. Published settings are public. Keep private details out of the editor.

To move a standalone design, open **OneMode & billing → Download settings**, then use **Import & export** in the signed-in editor. Review your business facts and prompts before publishing. The hosted editor ignores custom delivery URLs and business IDs in imports. Replace the previous standalone code with the hosted tag once. Subsequent edits go live when you publish and a visitor loads the page.

### Optional online booking

In **Business info → Booking page**, enter the public HTTPS address customers use to book with your business. Use a domain and path such as `https://example.com/book`. Leave out credentials, query strings, fragments and private links. The editor checks the format offline. Open the link in the preview to verify the business and destination before installing.

Visitors can ask about appointments and availability. New assistants also include a **Book an appointment** shortcut. For an existing design, add or edit a quick reply and select **Booking page**. Links stay hidden until you supply a valid address. Connecting a OneMode lead inbox does not choose a booking page. After importing settings or duplicating an assistant, enter the address again.

Only following a link opens the booking site. The widget adds no chat text or contact details to the address. Visitors complete their request on the booking page. For changes and cancellations the assistant directs visitors to the team. Callback requests still use their own consent form.

### OneMode leads and billing

For standalone code connected to onemode.app, in **OneMode & billing**, select **Connect OneMode**. Paste the public business ID from the `data-tenant-id` attribute of your OneMode widget. Only the ID goes to OneMode during lookup. Check the business name and confirm the destination. Change the exported code on your site to apply the connection. Reconnect after importing or duplicating an assistant.

OneMode requires a US number and accepts up to 300 characters of job, urgency, town and callback details combined. A new request must return a lead ID. If the phone number matches an existing request, visitors are told the new details were not saved. Preview entries are never submitted.

The [Pro setup page](https://yesonemode.com/start?plan=pro) starts a setup request. The assistant is included in the monthly Pro subscription. Existing account owners can [open OneMode billing](https://onemode.app/?tab=account&section=billing) to review their plan, start checkout or manage payment methods. The editor does not handle card information or create a separate subscription.

### Custom callback delivery

The exported widget works as a question-and-answer widget by default. To use a custom receiver instead of OneMode, enable **Lead capture** and supply a public HTTPS endpoint under your control. The editor checks URL format only. URLs with credentials, query strings or fragments are rejected. Duplicating an assistant clears the destination.

The widget submits JSON only when a visitor explicitly consents and submits the form. It never submits the chat transcript. An example payload is shown below.

```json
{
  "name": "Sample Visitor",
  "phone": "(202) 555-0117",
  "job": "Sink installation",
  "urgency": "This week",
  "town": "Lowell",
  "time": "Afternoon",
  "consent": true
}
```

Town and time are optional. The receiving service must validate the body, control spam, handle storage and notifications, and accept JSON POST requests from the website origin. Cross-origin receivers must support the browser's OPTIONS preflight for Content-Type. Return an HTTP success response with JSON `{"ok":true}` only after recording the request. Redirects, timeouts and missing acknowledgments leave delivery unconfirmed. Test receipt, retry behavior and routing on your staging site before going live. No hosting, inbox or notification service comes with this file.

## Review and development

The homepage and Try page retain their fixed example in `site.js` and link to this editor. The preview and the standalone widget both use `mountAssistant`. Answers are scripted. Identity and emergency questions take priority, followed by callback requests, booking help, exact FAQ matches, keyword phrases and general business facts. An unknown question uses your fallback. The widget cannot confirm appointments or dispatch help.

From the repository root, rebuild the portable file with Node.js 22 or later.

```sh
node studio/package.mjs "../Website Assistant.html"
```

Run the tests with Playwright and Chromium available to Node. Set `PLAYWRIGHT_MODULE` and `CHROMIUM_PATH` to point to existing installations if needed.

```sh
node --test tests/*.mjs
```

The tests use browser fixtures and mocked delivery. They do not contact a real business or verify a live inbox.
