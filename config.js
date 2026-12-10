/*
  SNBP Daily Task — settings
  ---------------------------------------------------------------
  1. Paste your Firebase web app settings below (Firebase console →
     Project settings → General → Your apps → SDK setup and configuration → Config).
     These values are not secret: Firebase protects your data with the
     rules in firestore.rules, not by hiding this key.
  2. Commit the file. GitHub Pages updates the live site within a minute.
*/
window.SNBP_CONFIG = {
  firebase: {
    apiKey: "AIzaSyAZLvpA3ZgIr_JIfRxPQf3Qg-nDMku5ZY0",
    authDomain: "snbp-daily-task.firebaseapp.com",
    projectId: "snbp-daily-task",
    storageBucket: "snbp-daily-task.firebasestorage.app",
    messagingSenderId: "385869101113",
    appId: "1:385869101113:web:79afbb1cfad622053f75e8"
  },

  // Employee IDs are turned into login names like "emp001@snbp.staff".
  // No email is ever sent to these addresses. Leave as is unless you have a reason to change it.
  loginDomain: "snbp.staff",

  // Hour (24h clock) when the evening log closes. Shown as a countdown in the header.
  closeHour: 21,

  // Name shown in the header.
  orgName: "SNBP"
};
