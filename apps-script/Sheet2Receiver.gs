// SHEET 2 SCRIPT (novuselc2026@gmail.com): saves every lead in Sheet 2 and emails novuselc2026@gmail.com + the Group.
// The website sends each form here right after the main script (Sheet 1 + email to novuselc@gmail.com) confirms it.
// Deploy as: Web app, Execute as: Me, Who has access: Anyone.
var SHEET_URL_2 = 'https://docs.google.com/spreadsheets/d/1yaSPZE1Ti8-zXl9W4nFLJns_DpivML9EQT9wmIJ2u7g/edit?usp=sharing';
var NOTIFY_EMAIL_2 = 'novuselc2026@gmail.com,novus_support@decisive.in';

var SHEET_NAME = 'Leads';
// Used only if the sheet is completely empty. Otherwise the script follows the headers already in row 1.
var HEADERS = ['Parent Name', 'Mobile', 'Age', 'Programme', 'Submitted Date'];
var PROGRAMMES = ['Parent Toddler', 'Senior Toddler', 'Pre-Primary 1', 'Pre-Primary 2'];
var KEEP_IDS_MS = 3 * 24 * 60 * 60 * 1000;   // remember submission ids for 3 days, so a resend never repeats a row or an email

function doPost(e) {
  try {
    var d = JSON.parse(e.postData.contents);
    var name = clean_(d.parent_name), mobile = clean_(d.mobile), age = clean_(d.child_age), programme = clean_(d.programme);
    // Same checks as the website form
    if (!name || !/^\+91[6-9]\d{9}$/.test(mobile) || !age || !/\d/.test(age) || PROGRAMMES.indexOf(programme) === -1) {
      return json_({ success: false, error: 'rejected' });
    }
    var id = String(d.submission_id || '').replace(/[^\w-]/g, '').slice(0, 64);
    var now = new Date();
    var saved = false;

    var lock = LockService.getScriptLock();
    lock.waitLock(10000);
    try {
      var props = PropertiesService.getScriptProperties();

      // 1) Save in Sheet 2 (skipped if this submission was already saved)
      if (id && props.getProperty('ROW_' + id)) {
        saved = true;
      } else {
        try {
          var ss = SpreadsheetApp.openByUrl(SHEET_URL_2);
          var sheet = ss.getSheetByName(SHEET_NAME) || ss.insertSheet(SHEET_NAME);
          appendLead_(sheet, HEADERS, { date: now, name: name, mobile: "'" + mobile, age: age, programme: programme });
          saved = true;
          if (id) props.setProperty('ROW_' + id, String(Date.now()));
        } catch (sheetErr) {
          console.error('Sheet 2 save failed: ' + sheetErr);
        }
      }

      // 2) Email novuselc2026 + the Group (skipped if this submission was already emailed)
      if (!(id && props.getProperty('MAIL_' + id))) {
        try {
          MailApp.sendEmail({
            to: NOTIFY_EMAIL_2,
            subject: 'New enquiry: ' + name + ' – ' + programme,
            body: 'New enquiry from the Novus landing page\n\n' +
              'Parent name: ' + name + '\n' +
              'Mobile: ' + mobile + '\n' +
              "Child's age: " + age + '\n' +
              'Programme: ' + programme + '\n' +
              'Time: ' + Utilities.formatDate(now, 'Asia/Kolkata', "EEE MMM dd yyyy HH:mm:ss 'GMT+0530 (India Standard Time)'")
          });
          if (id) props.setProperty('MAIL_' + id, String(Date.now()));
        } catch (mailErr) {
          console.error('Mail failed: ' + mailErr);
        }
      }

      if (Math.random() < 0.1) prune_(props);
    } finally {
      lock.releaseLock();
    }
    // If the row could not be saved, report failure so the website tries once more (the email is not repeated)
    return json_(saved ? { success: true } : { success: false, error: 'sheet_error' });
  } catch (err) {
    console.error(err);
    return json_({ success: false, error: 'server_error' });
  }
}

function doGet() {
  return json_({ success: true, message: 'Sheet 2 receiver is live' });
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

function prune_(props) {
  var all = props.getProperties(), now = Date.now();
  Object.keys(all).forEach(function (k) {
    if ((k.indexOf('ROW_') === 0 || k.indexOf('MAIL_') === 0) && now - Number(all[k]) > KEEP_IDS_MS) props.deleteProperty(k);
  });
}

// Same cleaning as the main script, so both sheets and both emails hold identical values
function clean_(v) {
  var s = String(v == null ? '' : v).trim().slice(0, 300);
  return /^[=+\-@]/.test(s) && !/^\+91\d+$/.test(s) ? "'" + s : s;
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
