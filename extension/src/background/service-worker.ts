/**
 * The toolbar button opens the calculator in a tab: the forms and the calculation
 * report need more room than a popup has. No permission is needed to open the
 * extension's own page.
 */
chrome.action.onClicked.addListener(() => {
  void chrome.tabs.create({ url: chrome.runtime.getURL("app.html") });
});
