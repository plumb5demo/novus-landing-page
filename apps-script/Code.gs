// Google Sheet where every lead is saved
var SHEET_URL = 'https://docs.google.com/spreadsheets/d/1Pjx2Nmmd3FtrtOjoEvBoRgsNkvJjUeER-tcI3DS5GmI/edit?usp=sharing';

var SHEET_NAME = 'Leads';
var NOTIFY_EMAIL = 'novuselc@gmail.com';
var HEADERS = ['Submitted At', 'Parent Name', 'Mobile', 'Child Age', 'Programme'];

function doPost(e) {
  try {
    var d = JSON.parse(e.postData.contents);
    if (!d.parent_name || !d.mobile || !d.child_age || !d.programme) {
      return json_({ success: false, error: 'missing_fields' });
    }

    // 1) Save the lead in the Google Sheet
    var lock = LockService.getScriptLock();
    lock.waitLock(10000);
    try {
      var ss = SpreadsheetApp.openByUrl(SHEET_URL);
      var sheet = ss.getSheetByName(SHEET_NAME) || ss.insertSheet(SHEET_NAME);
      if (sheet.getLastRow() === 0) {
        sheet.appendRow(HEADERS);
        sheet.setFrozenRows(1);
        sheet.getRange(1, 1, 1, HEADERS.length).setFontWeight('bold');
      }
      sheet.appendRow([new Date(), clean_(d.parent_name), "'" + clean_(d.mobile), clean_(d.child_age), clean_(d.programme)]);
    } finally {
      lock.releaseLock();
    }

    // 2) Email the lead at the same time
    try {
      MailApp.sendEmail({
        to: NOTIFY_EMAIL,
        subject: 'New enquiry: ' + clean_(d.parent_name) + ' – ' + clean_(d.programme),
        body: 'New enquiry from the Novus landing page\n\n' +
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

function doGet() {
  return json_({ success: true, message: 'Novus lead endpoint is live' });
}

function clean_(v) {
  var s = String(v == null ? '' : v).trim().slice(0, 300);
  return /^[=+\-@]/.test(s) && !/^\+91\d+$/.test(s) ? "'" + s : s;
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
