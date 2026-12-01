# Γιατί δεν έρχεται η απόδειξη στο email, και πώς το συνδέεις

Διάβασα τον κώδικα που υπάρχει στο repo (`main`): `viva-webhook`, `viva-process`, `fiscal-issue-sale`, `fiscal-email-worker`,
`_shared/fiscal/email.ts`, `scripts/viva-setup.sh`. Το email **δεν μπορεί να φτάσει** με τη σημερινή κατάσταση, για **πέντε ανεξάρτητους λόγους**.
Πρέπει να διορθωθούν όλοι.

## Η αλυσίδα, και πού κόβεται

```
Πληρωμή Viva → viva-webhook / verify-viva-payment → η παραγγελία γίνεται "paid"     (δουλεύει)
        ↓
   [1] ΚΑΝΕΙΣ ΚΛΗΣΗ στο fiscal-issue-sale;                                    ← ΔΕΝ υπάρχει τίποτα που να το καλεί
        ↓
   [2] το fiscal-issue-sale αυθεντικοποιείται στη Viva Fiscal                 ← σφάλμα κώδικα στο token (διορθώνεται με patch)
        ↓
   έγγραφο "signed" + ουρά email
        ↓
   [3] ΚΑΝΕΙ ΚΛΗΣΗ κάποιος στο fiscal-email-worker (cron);                    ← δεν υπήρχε cron / FISCAL_CRON_SECRET
        ↓
   [4] Resend: ο παραλήπτης επιτρέπεται;                                       ← χωρίς domain ΜΟΝΟ στο δικό σου email
        ↓
   [5] Το κείμενο του email                                                     ← δεν είχε στοιχεία εκδότη
```

### [1] Τίποτα δεν δημιουργεί το παραστατικό
Το webhook και το `viva-process` μόνο σημειώνουν την παραγγελία ως πληρωμένη. Δεν καλούν πουθενά το `fiscal-issue-sale`.
**Διόρθωση:** νέο function `fiscal-sweep` (στο πακέτο). Τρέχει κάθε λεπτό, βρίσκει πληρωμένες πληρωμές Viva χωρίς παραστατικό (από το `FISCAL_ISSUE_SINCE` και μετά)
και καλεί το `fiscal-issue-sale`, που τα ελέγχει ξανά και είναι idempotent.

### [2] Σφάλμα αυθεντικοποίησης
Το `fiscal-issue-sale` περνούσε στο `postReceipt` τη συνάρτηση `getFiscalAccessToken` (που θέλει `environment, credentials, signal`) εκεί που αναμένεται
`(signal) => token`. Αποτέλεσμα: αποτυχία πριν από κάθε κλήση προς τη Viva. **Διόρθωση:** το `apply-phase4-patches.py` το αντικαθιστά με
`makeFiscalTokenProvider(...)`.

### [3] Δεν στέλνεται η ουρά email
Το `fiscal-email-worker` δουλεύει μόνο όταν το καλεί cron με την κεφαλίδα `x-fiscal-cron-secret`. Το παλιό `viva-setup.sh` δεν όριζε το `FISCAL_CRON_SECRET` ούτε cron για το
worker. **Διόρθωση:** το νέο `viva-setup.sh` (μενού 3 και 6) ορίζει το secret και γράφει το `fiscal-cron.sql` για `fiscal-sweep` και `fiscal-email-worker`.

### [4] Resend χωρίς domain: **μόνο στο δικό σου email**
Αυτό είναι το πιο πιθανό σύμπτωμα όταν «πλήρωσα ως πελάτης και δεν ήρθε τίποτα». Σύμφωνα με τα docs της Resend, χωρίς επαληθευμένο domain μπορείς να στείλεις μόνο
από `onboarding@resend.dev` και μόνο **στη διεύθυνση του λογαριασμού σου Resend**· οποιονδήποτε άλλον παραλήπτη τον απορρίπτει (σφάλμα 403).

**Τι να κάνεις:**

| Στόχος | Λύση |
|---|---|
| Δοκιμές **τώρα**, χωρίς domain | Κάνε τη δοκιμαστική αγορά με email πελάτη = **το email του λογαριασμού σου στη Resend**. Βάλε `RESEND_FROM_EMAIL=onboarding@resend.dev`. |
| Πραγματικοί πελάτες (**απαραίτητο για LIVE**) | Πάρε ένα domain (π.χ. `.gr` ή `.com`, μερικά ευρώ τον χρόνο) από οποιονδήποτε πάροχο. Στη Resend: *Domains → Add Domain*, βάλε τις εγγραφές DNS (SPF, DKIM) που σου δείχνει, περίμενε *Verified*. Μετά `RESEND_FROM_EMAIL=receipts@τοdomainσου.gr`. |

Το domain **δεν** χρειάζεται να είναι το domain του site. Το https που χρειάζεται η Viva το έχεις ήδη: οι διευθύνσεις του Supabase (`https://kvnpixezrebxuvgbznqr.supabase.co/functions/v1/...`)
είναι https, και το site σου έχει https διεύθυνση από τη φιλοξενία. Για τα email, όμως, το subdomain `*.lovable.app` ή `*.supabase.co` **δεν** μπορεί να επαληθευτεί στη Resend
(δεν ελέγχεις το DNS του).

### [5] Το κείμενο του email
Το υπάρχον email έγραφε μόνο «Your receipt», κωδικό και ποσό. Δεν είχε στοιχεία εκδότη (επωνυμία, ΑΦΜ, ΔΟΥ). Επιπλέον η συνάρτηση `escapeHtmlText` φαινόταν να
μην κάνει πραγματικό escape (τα `.replace` αντικαθιστούσαν χαρακτήρες με τον ίδιο χαρακτήρα). Το patch βάζει σωστό escape και προσθέτει τον εκδότη
από τα secrets `FISCAL_ISSUER_LEGAL_NAME`, `FISCAL_ISSUER_ADDRESS`, `FISCAL_ISSUER_TAX_OFFICE`, `FISCAL_MERCHANT_VAT`.

## Σύνδεση: βήμα-βήμα

1. Εφάρμοσε τα patches και τα migrations (`VIVA_FISCAL_AADE_SETUP.md`, §6).
2. Resend: φτιάξε λογαριασμό → *API Keys → Create* (Sending access αρκεί) → κράτα το κλειδί `re_...`.
3. `./scripts/viva-setup.sh` → μενού **4** (Resend): βάζεις το κλειδί (κρυφή εισαγωγή), το From email και το όνομα.
4. `./scripts/viva-setup.sh` → μενού **2** (προφίλ) και **3** (activate): ορίζει `FISCAL_ISSUE_SINCE` και τα στοιχεία εκδότη.
5. Μενού **5** (deploy) → ελέγχει ότι το `fiscal-sweep` και το `fiscal-email-worker` είναι κλειδωμένα χωρίς secret (401).
6. Μενού **6**: δημιουργεί `fiscal-cron.sql`. Άνοιξε το SQL editor του Supabase, ενεργοποίησε τα extensions **pg_cron** και **pg_net**
   (Database → Extensions), τρέξε το αρχείο και **σβήσε το** (περιέχει secret).
7. Κάνε δοκιμαστική αγορά στο DEMO με email πελάτη = το email της Resend (αν δεν έχεις domain). Μετά από 1–3 λεπτά:
   - Admin → Fiscal Control Center → έγγραφο `signed`;
   - Admin → Email deliveries → `sent` (με Provider message ID);
   - Στη Resend: *Emails* → βλέπεις την αποστολή.

## Πώς διαγιγνώσκεις ποιο βήμα κόβεται

| Τι βλέπεις στο Admin | Σημαίνει |
|---|---|
| Κανένα έγγραφο για την πληρωμή | Βήμα [1]: δεν τρέχει το `fiscal-sweep`, ή λείπει `FISCAL_ISSUE_SINCE`, ή η πληρωμή είναι παλιότερη από αυτό, ή η παραγγελία δεν έγινε `paid` |
| Έγγραφο `pending` | Βήμα [2]: δες τα logs του `fiscal-issue-sale` (Supabase → Edge Functions → Logs): λείπουν `VIVA_*_CLIENT_*` ή `FISCAL_*` secrets, ή η Viva δεν έχει ενεργοποιήσει Viva Fiscal |
| Έγγραφο `rejected` | Η Viva/ΑΑΔΕ απέρριψαν το παραστατικό· μήνυμα στο audit log |
| Έγγραφο `signed`, email `queued` για ώρα | Βήμα [3]: δεν τρέχει το cron του worker |
| Email `failed`/`dead` με σφάλμα 403 / "only send to your own email" | Βήμα [4]: domain |
| Email `sent` αλλά δεν το βλέπεις | Δες spam· στη Resend δες την κατάσταση παράδοσης (bounced/complained) |

## Τι ΔΕΝ είναι αυτό το email

Η Viva Fiscal είναι ο πάροχος που υπογράφει και διαβιβάζει στην ΑΑΔΕ. Το email είναι η ένδειξη προς τον πελάτη με τα στοιχεία του παραστατικού.
**Δεν είναι PDF** και **δεν περιέχει QR εικόνα**. Αν ο λογιστής ή η Viva απαιτούν συγκεκριμένο τυπωμένο παραστατικό (π.χ. με QR), χρειάζεται επιπλέον ανάπτυξη.
Μην ισχυρίζεσαι προς πελάτες ότι το email είναι «η επίσημη απόδειξη» μέχρι να το επιβεβαιώσει ο λογιστής σου.

Για το κανάλι **απευθείας myDATA** το email (`mydata-issue`) στέλνεται μόνο όταν η ΑΑΔΕ έχει επιστρέψει UID και ΜΑΡΚ, και τα DEMO παραστατικά δεν στέλνονται ποτέ σε πελάτες.
