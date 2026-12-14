/**
 * Novus landing page – lead capture.
 * Saves each enquiry to a Google Sheet and emails a copy to NOTIFY_EMAIL.
 * Paste into the Apps Script editor, then Deploy > New deployment > Web app
 * (Execute as: Me, Who has access: Anyone).
 */
var SHEET_ID = '1eq6mt7vWLQgCFtRn6XMT0F8VIatWxLQUWaDzd4R-5JU'; // from the sheet URL: /spreadsheets/d/<THIS>/edit
var SHEET_NAME = 'Leads';
var NOTIFY_EMAIL = 'novuselc2026@gmail.com';

var HEADERS = ['Submitted At', 'Parent Name', 'Mobile', 'Child Age', 'Programme'];

function doPost(e) {
  try {
    var d = JSON.parse(e.postData.contents);

    // Basic server-side checks
    if (!d.parent_name || !d.mobile || !d.child_age || !d.programme) {
      return json_({ success: false, error: 'missing_fields' });
    }

    var lock = LockService.getScriptLock();
    lock.waitLock(10000);
    try {
      var ss = SpreadsheetApp.openById(SHEET_ID);
      var sheet = ss.getSheetByName(SHEET_NAME) || ss.insertSheet(SHEET_NAME);
      if (sheet.getLastRow() === 0) {
        sheet.appendRow(HEADERS);
        sheet.setFrozenRows(1);
        sheet.getRange(1, 1, 1, HEADERS.length).setFontWeight('bold');
      }
      var row = [
        new Date(), clean_(d.parent_name), "'" + clean_(d.mobile), clean_(d.child_age), clean_(d.programme)
      ];
      sheet.appendRow(row);
    } finally {
      lock.releaseLock();
    }

    // Email notification (don't fail the lead if mail fails)
    try {
      MailApp.sendEmail({
        to: NOTIFY_EMAIL,
        subject: 'New enquiry: ' + clean_(d.parent_name) + ' – ' + clean_(d.programme),
        body:
          'New enquiry from the Novus landing page\n\n' +
          'Parent name: ' + clean_(d.parent_name) + '\n' +
          'Mobile: ' + clean_(d.mobile) + '\n' +
          "Child's age: " + clean_(d.child_age) + '\n' +
'Programme: ' + clean_(d.programme) + '\n' +
          'Time: ' + new Date().toString()
      });
    } catch (mailErr) {
      console.error('Mail failed: ' + mailErr);
    }

    return json_({ success: true });
  } catch (err) {
    console.error(err);
    return json_({ success: false, error: 'server_error' });
  }
}

// Visiting the URL in a browser just confirms it is live.
function doGet() {
  return json_({ success: true, message: 'Novus lead endpoint is live' });
}

function clean_(v) {
  // Trim, cap length, and neutralise spreadsheet formula injection.
  var s = String(v == null ? '' : v).trim().slice(0, 300);
  return /^[=+\-@]/.test(s) && !/^\+91\d+$/.test(s) ? "'" + s : s;
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

// Run this once from the editor to grant Sheets + Mail permissions and test.
function testSetup() {
  doPost({ postData: { contents: JSON.stringify({
    parent_name: 'Test Parent', mobile: '+919999999999', child_age: '3 years',
    programme: 'Pre-Primary 1', form_location: 'test'
  }) } });
}
