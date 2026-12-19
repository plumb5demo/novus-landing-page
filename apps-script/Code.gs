// MAIN SCRIPT (novuselc@gmail.com): saves every lead in Sheet 1 and emails novuselc@gmail.com.
// Google Sheet where every lead is saved
var SHEET_URL = 'https://docs.google.com/spreadsheets/d/1Pjx2Nmmd3FtrtOjoEvBoRgsNkvJjUeER-tcI3DS5GmI/edit?usp=sharing';

var SHEET_NAME = 'Leads';
var NOTIFY_EMAIL = 'novuselc@gmail.com';
// Used only if the sheet is completely empty. Otherwise the script follows the headers already in row 1.
var HEADERS = ['Parent Name', 'Mobile', 'Age', 'Programme', 'Submitted Date'];

function doPost(e) {
  try {
    var d = JSON.parse(e.postData.contents);
    if (!d.parent_name || !d.mobile || !d.child_age || !d.programme) {
      return json_({ success: false, error: 'missing_fields' });
    }

    // 1) Save the lead in the Google Sheet (each value goes under its matching header)
    var lock = LockService.getScriptLock();
    lock.waitLock(10000);
    try {
      var ss = SpreadsheetApp.openByUrl(SHEET_URL);
      var sheet = ss.getSheetByName(SHEET_NAME) || ss.insertSheet(SHEET_NAME);
      appendLead_(sheet, HEADERS, {
        date: new Date(),
        name: clean_(d.parent_name),
        mobile: "'" + clean_(d.mobile),
        age: clean_(d.child_age),
        programme: clean_(d.programme)
      });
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

// ---------- Column matching by header name (works with any column order) ----------
var FIELD_NAMES = {
  date: ['submittedat', 'submitteddate', 'submittedon', 'submittedtime', 'date', 'datetime', 'timestamp', 'time'],
  name: ['parentname', 'parentsname', 'name', 'parent'],
  mobile: ['mobile', 'mobilenumber', 'mobileno', 'phone', 'phonenumber', 'contact', 'contactnumber'],
  age: ['childage', 'childsage', 'age'],
  programme: ['programme', 'program', 'programmeinterestedin', 'programinterestedin', 'course']
};

function appendLead_(sheet, defaultHeaders, lead) {
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(defaultHeaders);
    sheet.setFrozenRows(1);
    sheet.getRange(1, 1, 1, defaultHeaders.length).setFontWeight('bold');
  }
  var headers = sheet.getRange(1, 1, 1, Math.max(sheet.getLastColumn(), 1)).getValues()[0];
  var row = [], placed = {};
  for (var i = 0; i < headers.length; i++) {
    var key = String(headers[i]).toLowerCase().replace(/[^a-z0-9]/g, '');
    row.push('');
    for (var f in FIELD_NAMES) {
      if (!placed[f] && FIELD_NAMES[f].indexOf(key) !== -1) { row[i] = lead[f]; placed[f] = true; break; }
    }
  }
  // A value whose column was not found is added at the end of the row, so nothing is ever lost
  ['date', 'name', 'mobile', 'age', 'programme'].forEach(function (f) { if (!placed[f]) row.push(lead[f]); });
  sheet.appendRow(row);
}

function clean_(v) {
  var s = String(v == null ? '' : v).trim().slice(0, 300);
  return /^[=+\-@]/.test(s) && !/^\+91\d+$/.test(s) ? "'" + s : s;
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
