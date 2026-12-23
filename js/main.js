document.addEventListener('DOMContentLoaded', () => {
    // --- Firebase Setup ---
    const firebaseConfig = {
        apiKey: "AIzaSyCwZjm9jmF8UHAzK7cIVtoUwuB27QX0zuA",
        authDomain: "luna2-ba3ec.firebaseapp.com",
        databaseURL: "https://luna2-ba3ec-default-rtdb.europe-west1.firebasedatabase.app",
        projectId: "luna2-ba3ec",
        storageBucket: "luna2-ba3ec.firebasestorage.app",
        messagingSenderId: "220309039843",
        appId: "1:220309039843:web:735b36668c63a01a20f3d6",
        measurementId: "G-HZ0K9S89JL"
    };
    // Initialize Firebase
    const app = firebase.initializeApp(firebaseConfig);
    const auth = firebase.auth();
    const database = firebase.database();

    // Ensure composer is a direct child of body to avoid stacking context issues
    document.body.appendChild(document.getElementById('composer-view'));

    // --- View Elements ---
    const authView = document.getElementById('auth-view');
    const pinSetupView = document.getElementById('pin-setup-view');
    const pinView = document.getElementById('pin-view');
    const journalsListView = document.getElementById('journals-list-view');
    const timelineView = document.getElementById('timeline-view');
    const composerView = document.getElementById('composer-view');
    const insightsView = document.getElementById('insights-view');
    const graphView = document.getElementById('graph-view');
    const mainTitle = document.getElementById('main-title');
    const journalFeed = document.getElementById('journal-feed');
    const fab = document.getElementById('fab');

    // --- Data Store ---
    let appData = {
        journals: [],
        currentJournalId: null,
        currentUser: null,
        currentFolderId: null, // To track the currently viewed folder
    };
    let currentlyEditingEntryId = null;
    let feedScope = null; // journal shown in the timeline; null = all entries
    let initialEntryState = null; // Used to check for unsaved changes
    let currentImageURL = null; // To hold the URL of an uploaded image before saving
    let calendarDate = new Date(); // State for the calendar's currently displayed month
    let insightsChart = {
        selectedYear: new Date().getFullYear(),
        allTime: true,
    };
    let journalsRef = null;

    const EMOTION_SETS = {
        'emotion_default': ['😀', '😍', '😊', '😭', '😠', '😴', '😎', '🤔', '🤯', '🥺', '😂', '🥳', '😳', '😞', '😒', '😔', '🥹', '😕', '😋', '😖', '😢', '🙂', '😤', '😓', '😐', '🙄', '🥱', '🤢', '🤒', '🤧', '🤕', '⚪'],
        'emotion_pool': ['🏊', '❌', '😊', '😫', '⚪']
    };

    const QUESTIONS_365 = [
        "מה הדבר שאתה הכי אוהב במראה החיצוני שלך?",
        "איפה היית רוצה להיות ברגע זה ממש?",
        "מהי מילת הסלנג שהכי מעצבנת אותך?",
        "על איזה עקרון או ערך בחיים לעולם לא תפר?",
        "מהי העצה הכי טובה שקיבלת מההורים שלך?",
        "אם היית יכול ללמוד לדבר שפה אחת באופן מיידי, איזו שפה זו הייתה?",
        "מתי בפעם האחרונה אמרת \"לא\" למשהו שבאמת לא רצית לעשות?",
        "איזה ריח מחזיר אותך הכי מהר לילדות?",
        "מה הדבר שאתה הכי גאה שהשגת בשלוש השנים האחרונות?",
        "אם היית יכול לאכול ארוחת ערב עם כל אדם (חי או מת), במי היית בוחר?",
        "איזה סרט או ספר גרם לך לשנות את דעתך על נושא מסוים?",
        "מה הדבר שגורם לך להרגיש בטוח בעצמך?",
        "מהו הפחד הכי גדול שמעכב אותך כרגע?",
        "מהי המתנה הכי טובה שאי פעם נתת למישהו?",
        "איזה חלום ילדות קטן לא התגשם, ואתה עדיין מתגעגע אליו?",
        "מי האדם שהכי היית רוצה להכיר טוב יותר?",
        "מה היית משנה בעולם אם הייתה לך כוח-על ליום אחד?",
        "מהי תחושת החרטה הגדולה ביותר שלך עד היום?",
        "איזה כישרון חבוי יש לך שהזנחת?",
        "מתי הרגשת שהצדקת את הציפיות של עצמך?",
        "מהו הדבר שאתה הכי אוהב באופי שלך?",
        "מה הדבר הכי מוזר שיצא לך לאכול?",
        "אם היית מנהל בית ספר, מה היה השיעור החובה הראשון שהיית מוסיף למערכת?",
        "מהי ההבטחה שאתה חייב לעצמך?",
        "מהו ההרגל שהכי היית רוצה להיפטר ממנו השנה?",
        "לאיזה רגע בחיים היית רוצה לחזור ליום אחד בלבד?",
        "מה הדבר שמעלה לך חיוך אוטומטי על הפנים?",
        "מהו \"יום חופש אידיאלי\" בעיניך (מרגע שאתה קם עד שאתה הולך לישון)?",
        "מהי המחשבה הכי פרועה שהייתה לך לאחרונה?",
        "מהי המילה שהכי מתארת את השנה הנוכחית שלך עד כה?",
        "איך היית משלים את המשפט: \"אני תמיד מופתע מכמה שאני...\"?",
        "איזו תיאוריית קונספירציה אתה הכי אוהב לשמוע (גם אם אתה לא מאמין בה)?",
        "מתי בפעם האחרונה נתת עזרה למישהו זר?",
        "מהו הדבר שהכי מדאיג אותך לגבי העתיד?",
        "איזה מקום בעולם הכי השפיע על הדרך שבה אתה רואה את החיים?",
        "מי המודל לחיקוי שלך, ומדוע?",
        "מהו הדבר הכי גדול שלמדת על כסף?",
        "אם היית יכול לשלוט בבני אדם באמצעות שיר אחד בלבד, איזה שיר היית בוחר?",
        "מהי התכונה שהכי היית רוצה לאמץ ממישהו אחר?",
        "מהו הדבר שאתה תמיד דוחה, ומתי תתחייב להתחיל אותו?",
        "מהו הדבר שהכי קשה לך לסלוח עליו לאחרים?",
        "מה הדבר שרוב האנשים לא יודעים עליך?",
        "אם היית יכול להמציא חג חדש, איך הוא היה נראה ומה היה שמו?",
        "איזה טיפוס של אדם מוציא ממך את הצד הפחות נחמד?",
        "מה היית אומר לגרסה הצעירה שלך, בן/בת 16?",
        "מה הדבר שנותן לך הכי הרבה אנרגיה?",
        "אם היית יכול \"לפגוש\" את הנשמה התאומה שלך, איפה הייתם נפגשים?",
        "איזו החלטה שקיבלת שינתה את מסלול חייך לחלוטין?",
        "איך נראה \"היום המושלם\" בעיניך?",
        "מתי בפעם האחרונה בכית, ולמה?",
        "מהו הדבר הכי קליל ולא חשוב שאתה אוהב להתווכח עליו?",
        "על מה אתה צריך לסלוח לעצמך?",
        "איזה ספורטאי, אמן או דמות ציבורית אתה מעריך במיוחד, ומדוע?",
        "מה הדבר הכי יפה שראית או שמעת היום?",
        "אם היית חיה, איזו חיה היית, ומדוע?",
        "מהו הדבר הכי טעים שאכלת היום?",
        "מהי המחווה הרומנטית הכי יפה שעשו עבורך?",
        "אם היית יכול לחיות בתוך סדרה/סרט כלשהו, במה היית בוחר/ת?",
        "מהו המקום שבו אתה מרגיש הכי \"בבית\", גם אם זה לא הבית הפיזי שלך?",
        "האם אתה אדם של בוקר או אדם של לילה?",
        "מה הדבר שהכי היית רוצה שיזכרו עליך אחרי שתמות?",
        "איזה משפט קצר או ציטוט אתה משתמש בו שוב ושוב?",
        "מהי הטעות הכי טובה שעשית בחיים (כזו שלמדת ממנה המון)?",
        "איך אתה מגדיר הצלחה? האם אתה מגדיר את עצמך כ\"מצליח\"?",
        "מהי השאלה שאתה הכי שונא כששואלים אותך?",
        "אם כסף לא היה שיקול, במה היית עוסק?",
        "על מה אתה אסיר תודה ברגע זה?",
        "מה הדבר הכי נועז שעשית בחייך?",
        "איזה שיעור בחיים היית רוצה שיהיה קל יותר ללמוד?",
        "אם היית יכול לדעת את האמת המוחלטת על שאלה אחת ביקום, מה היית שואל?",
        "איך אתה מטפל בעצמך כשאתה מרגיש שאתה על סף שחיקה?",
        "מי האדם שהכי משפיע על מצב הרוח שלך, ולמה?",
        "מהו המקום שהיית רוצה לחזור לבקר בו?",
        "איזה חלום יש לך שהוא \"קטן\" יחסית, אבל עדיין לא הגשמת אותו?",
        "מה הדבר שהכי קשה לך לשמוע בביקורת?",
        "מהי המטרה הראשית שלך לחודש הקרוב?",
        "מה אתה רואה כשאתה עוצם את העיניים ומדמיין את ה\"אני\" האידיאלי שלך?",
        "איזה שיר היית בוחר שיתנגן בכל פעם שאתה נכנס לחדר?",
        "מי האדם שמצחיק אותך יותר מכולם?",
        "מהו הדבר האחד שאתה חייב להספיק לפני שתמות (Bucket List)?",
        "מה הדבר שגורם לך להרגיש שאתה מבזבז את זמנך?",
        "מהי החלטת ה\"לא-להתנצל-יותר\" שלך?",
        "איזו דמות היסטורית אתה מעריך במיוחד, ולמה?",
        "מה היית רוצה שבן או בת הזוג (או החבר/הכי טוב/ה) שלך ידעו עליך?",
        "אם היית יכול לשנות את שמך הפרטי, איך היית קורא לעצמך?",
        "מהו הדבר שגוזל ממך הכי הרבה אנרגיה?",
        "איזה \"הרגל רע\" אתה אוהב שיש לך?",
        "איפה היית רוצה לחיות כשאתה מגיע לגיל פרישה?",
        "מהו הפתרון היצירתי ביותר שמצאת לבעיה לאחרונה?",
        "מהי הקנייה הגדולה ביותר שאתה מתכנן בקרוב (מכונית, דירה, טיול, וכו')?",
        "מתי בפעם האחרונה הרגשת שמערכת יחסים בינך לבין מישהו/י אחר/ת השתנתה לטובה?",
        "איזה פודקאסט או ערוץ יוטיוב שינה את הדרך שבה אתה חושב?",
        "מהי האמונה המגבילה שהכי קשה לך לשחרר?",
        "איזו מיומנות חדשה היית רוצה ללמוד בשנה הקרובה?",
        "מה הצבע שהכי מתאר את מצב הרוח שלך כרגע?",
        "מה הדבר הכי חשוב שאתה רוצה ללמד את ילדיך (או ילדים עתידיים/אחרים)?",
        "אם היית יכול לכתוב סיסמה (מוטו) לחייך, מה היא הייתה?",
        "מתי חווית את שיא הבדידות שלך, ואיך התגברת עליה?",
        "מהי מערכת היחסים בחייך שזקוקה לתיקון?",
        "מהו הזיכרון הכי חזק שיש לך מכיתה א'?",
        "מה הדבר הכי יפה שהכנת במו ידייך?",
        "אם היו לך עוד שעתיים פנויות ביום, איך היית משתמש בהן?",
        "איזו קומפלימנט קיבלת לאחרונה שבאמת נגע לליבך?",
        "מהו סוג החרדה שאתה הכי מזדהה איתו (לדוגמה: חרדת ביצוע, חרדה חברתית)?",
        "מי האדם שאתה הכי מתגעגע אליו כרגע?",
        "מה הדבר שאתה מחזיק בו רק \"כי צריך\", ולא כי אתה באמת אוהב אותו?",
        "מה הדבר שהיית רוצה להיות יותר טוב בו, אבל אתה לא מוכן להשקיע את הזמן הדרוש?",
        "מהו חוק אצבע אחד שאתה חי לפיו?",
        "מהי המחמאה שהכי היית רוצה לקבל על העבודה שלך?",
        "מהי חוויית הנסיעה הכי גרועה שהייתה לך (מטוס, רכבת, מכונית)?",
        "איזו הרגשה (כעס, שמחה, עצב, וכו') אתה מרשה לעצמך להרגיש הכי פחות?",
        "ממה אתה הכי מפחד שאנשים אחרים יחשבו עליך?",
        "מה הדבר האחרון שגרם לך לצחוק בקול רם?",
        "האם אתה מגדיר את עצמך כאדם מאושר? למה?",
        "מהו הדבר שבגללו אתה לא מוכן להתפשר, גם אם זה גורם לחיכוכים?",
        "אם היית יכול \"למחוק\" חודש אחד מהשנה האחרונה, איזה חודש זה היה ולמה?",
        "מהו העיקרון המנחה שלך כשאתה מקבל החלטה גדולה?",
        "מהי הדרך הכי טובה בשבילך להירגע אחרי יום לחוץ?",
        "איזה ספר קלאסי (ישן) לדעתך כל אדם חייב לקרוא?",
        "מה הדבר שהכי היית רוצה לשנות במערכת החינוך הנוכחית?",
        "מהי המילה שהכי מתארת את השנה החולפת שלך?",
        "מהי ההצלחה הגדולה ביותר שלך עד היום?",
        "מהו זיכרון הילדות הכי חזק שלך?",
        "מי היה המורה שהשפיע עליך הכי הרבה, ומדוע?",
        "מה היה הצעצוע האהוב עליך כילד?",
        "מה היה הספר הראשון שבאמת אהבת?",
        "איך נראתה ארוחת הערב המשפחתית כשהיית ילד?",
        "מה היה החלום שלך כשהיית בן 10? האם הוא התגשם?",
        "לאיזה גיל אתה הכי מחכה להגיע?",
        "איזה חותם היית רוצה להשאיר בעולם?",
        "מה הצעד הבא בקריירה שלך?",
        "מהי התכונה הכי חשובה לך בחבר טוב?",
        "למי היית רוצה להגיד \"תודה\" ולא הספקת?",
        "עם מי אתה מדבר כשאתה מרגיש למטה?",
        "מי האדם שהכי השפיע על השקפת העולם שלך?",
        "אם היית זוכה בלוטו מחר, מה הדבר הראשון שהיית קונה?",
        "אם היית יכול לשנות אירוע היסטורי אחד, מה הוא היה?",
        "אם היו כותבים ספר על חייך, מה היה שמו?",
        "אם היית צריך לוותר על חוש אחד (ראייה, שמיעה וכו'), על מה היית מוותר?",
        "מה הדאגה הכי גדולה שלך נכון לעכשיו"
    ];

    // Question of the day: rotates by local date, answered or not
    function dailyQuestion() {
        const d = new Date();
        const day = Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5);
        const [savedDay, offset] = (localStorage.getItem('luna_q_swap') || '').split(':').map(Number);
        return QUESTIONS_365[(day + (savedDay === day ? offset : 0)) % QUESTIONS_365.length];
    }
    window.lunaDailyQuestion = dailyQuestion;
    window.lunaSwapQuestion = () => {
        const d = new Date();
        const day = Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5);
        const [savedDay, offset] = (localStorage.getItem('luna_q_swap') || '').split(':').map(Number);
        localStorage.setItem('luna_q_swap', `${day}:${(savedDay === day ? offset : 0) + 37}`);
    };

    // --- Helper Functions ---
    function showToast(message) {
        const container = document.getElementById('toast-container');
        const toast = document.createElement('div');
        toast.className = 'toast-message';
        toast.textContent = message;
        container.appendChild(toast);

        // Animate in
        setTimeout(() => {
            toast.classList.add('show');
        }, 10); // Small delay to ensure the element is in the DOM before animating

        // Animate out and remove
        setTimeout(() => {
            toast.classList.remove('show');
            toast.addEventListener('transitionend', () => {
                toast.remove();
            });
        }, 3000); // 3 seconds visible
    }

    function showConfirmModal(title, message, onConfirm) {
        const modal = document.getElementById('confirm-modal');
        const titleEl = document.getElementById('confirm-modal-title');
        const msgEl = document.getElementById('confirm-modal-message');
        const cancelBtn = document.getElementById('confirm-modal-cancel-btn');
        const okBtn = document.getElementById('confirm-modal-ok-btn');

        titleEl.textContent = title;
        msgEl.textContent = message;

        // Clean up old listeners to avoid stacking
        const newCancelBtn = cancelBtn.cloneNode(true);
        cancelBtn.parentNode.replaceChild(newCancelBtn, cancelBtn);

        const newOkBtn = okBtn.cloneNode(true);
        okBtn.parentNode.replaceChild(newOkBtn, okBtn);

        newCancelBtn.addEventListener('click', () => {
            modal.style.display = 'none';
        });

        newOkBtn.addEventListener('click', () => {
            modal.style.display = 'none';
            if (onConfirm) onConfirm();
        });

        modal.style.display = 'flex';
    }

    function formatISODateForDisplay(isoString) {
        const date = new Date(isoString);
        return date.toLocaleDateString('en-US', {
            month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: 'numeric', hour12: true
        });
    }

    function migrateJournalParentIds() {
        if (!journalsRef) return;
        appData.journals.forEach(journal => {
            // Check if parentId is missing (undefined)
            if (typeof journal.parentId === 'undefined') {
                journalsRef.child(journal.id).update({ parentId: null });
            }
        });
    }

    const localDay = (value) => {
        const d = new Date(value);
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    };

    function formatISOForInput(isoString) {
        const date = new Date(isoString);
        const timezoneOffset = date.getTimezoneOffset() * 60000;
        const localDate = new Date(date.getTime() - timezoneOffset);
        return localDate.toISOString().slice(0, 16);
    }

    function formatDateForComposerView(isoString) {
        const date = new Date(isoString);
        const options = {
            year: 'numeric',
            month: 'long',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit'
        };
        return date.toLocaleDateString('he-IL', options);
    }

    function isHebrew(text) {
        const hebrewRegex = /[\u0590-\u05FF]/;
        return hebrewRegex.test(text);
    }

    function sanitizeHtml(html) {
        const parser = new DOMParser();
        const doc = parser.parseFromString(html, 'text/html');
        const newBody = document.createElement('body');

        function traverse(node, parent) {
            if (node.nodeType === Node.TEXT_NODE) {
                parent.appendChild(node.cloneNode());
            } else if (node.nodeType === Node.ELEMENT_NODE) {
                const tagName = node.tagName.toLowerCase();
                let newNode = null;

                if (tagName === 'a') {
                    // Check if it's a real link with href
                    if (node.hasAttribute('href')) {
                        newNode = document.createElement('a');
                        newNode.href = node.getAttribute('href');
                        newNode.target = '_blank';
                        newNode.textContent = node.textContent;
                    } else {
                        // If it's an anchor without href, just keep the text
                         const textNode = document.createTextNode(node.textContent);
                         parent.appendChild(textNode);
                         return; // Done with this node
                    }
                } else if (tagName === 'br') {
                    newNode = document.createElement('br');
                } else if (['div', 'p', 'ul', 'ol', 'li', 'blockquote'].includes(tagName)) {
                    newNode = document.createElement(tagName);
                    newNode.setAttribute('dir', 'auto');
                    // We intentionally strip styles/classes to keep it clean, per requirement.
                } else if (tagName === 'b' || tagName === 'strong') {
                    newNode = document.createElement('strong');
                } else if (tagName === 'i' || tagName === 'em') {
                    newNode = document.createElement('em');
                }

                if (newNode) {
                    parent.appendChild(newNode);
                    Array.from(node.childNodes).forEach(child => traverse(child, newNode));
                } else {
                    // Unwrap other tags
                    Array.from(node.childNodes).forEach(child => traverse(child, parent));
                }
            }
        }

        Array.from(doc.body.childNodes).forEach(child => traverse(child, newBody));
        return newBody.innerHTML;
    }

    function linkifyHtml(html) {
        const div = document.createElement('div');
        div.innerHTML = html;

        function traverseAndLinkify(node) {
            if (node.nodeType === Node.TEXT_NODE) {
                const text = node.textContent;
                const urlRegex = /(https?:\/\/[^\s]+)/g;
                if (urlRegex.test(text)) {
                    const fragment = document.createDocumentFragment();
                    let lastIdx = 0;
                    text.replace(urlRegex, (match, url, idx) => {
                        fragment.appendChild(document.createTextNode(text.slice(lastIdx, idx)));
                        const a = document.createElement('a');
                        a.href = url;
                        a.target = '_blank';
                        a.textContent = url;
                        fragment.appendChild(a);
                        lastIdx = idx + match.length;
                    });
                    fragment.appendChild(document.createTextNode(text.slice(lastIdx)));
                    node.parentNode.replaceChild(fragment, node);
                }
            } else if (node.nodeType === Node.ELEMENT_NODE) {
                if (node.tagName !== 'A' && node.tagName !== 'BUTTON' && node.tagName !== 'INPUT') {
                    Array.from(node.childNodes).forEach(traverseAndLinkify);
                }
            }
        }

        traverseAndLinkify(div);
        return div.innerHTML;
    }

    function countWords(str) {
        const cleanString = str.replace(/<\/?[^>]+(>|$)/g, " ").trim();
        if (cleanString === '') return 0;
        return cleanString.split(/\s+/).length;
    }

    function hideAllViews() {
        document.querySelectorAll('.view-screen').forEach(view => {
            view.style.display = 'none';
        });
    }

    async function hashPin(pin) {
        const encoder = new TextEncoder();
        const data = encoder.encode(pin);
        const hashBuffer = await crypto.subtle.digest('SHA-256', data);
        const hashArray = Array.from(new Uint8Array(hashBuffer));
        return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
    }

    function showLoadingIndicator() {
        document.body.classList.add('loading');
    }

    function hideLoadingIndicator() {
        document.body.classList.remove('loading');
    }

    function imageToBase64(file, maxWidth = 1024, quality = 0.7) {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.readAsDataURL(file);
            reader.onload = (event) => {
                const img = new Image();
                img.src = event.target.result;
                img.onload = () => {
                    const canvas = document.createElement('canvas');
                    let width = img.width;
                    let height = img.height;

                    if (width > height) {
                        if (width > maxWidth) {
                            height *= maxWidth / width;
                            width = maxWidth;
                        }
                    } else {
                        if (height > maxWidth) {
                            width *= maxWidth / height;
                            height = maxWidth;
                        }
                    }

                    canvas.width = width;
                    canvas.height = height;
                    const ctx = canvas.getContext('2d');
                    ctx.drawImage(img, 0, 0, width, height);

                    // Get the data URL with specified quality
                    const dataUrl = canvas.toDataURL('image/jpeg', quality);
                    resolve(dataUrl);
                };
                img.onerror = (error) => reject(error);
            };
            reader.onerror = (error) => reject(error);
        });
    }


    // --- UI Rendering ---
    function renderJournalFeed(entries, showJournalName = false, container = journalFeed) {
        container.innerHTML = '';
        if (entries.length === 0) {
            if (container.id === 'entries-for-date-view') {
                container.innerHTML = '<p class="no-entries-message">אין רשומות בתאריך זה.</p>';
            }
            return;
        }

        let lastMonth = null;

        entries.forEach(entry => {
            const entryDate = new Date(entry.date);
            const currentMonth = entryDate.toLocaleDateString('he-IL', { month: 'long', year: 'numeric' });

            if (currentMonth !== lastMonth) {
                const monthHeader = document.createElement('h2');
                monthHeader.className = 'month-header';
                monthHeader.textContent = currentMonth;
                container.appendChild(monthHeader);
                lastMonth = currentMonth;
            }

            const card = document.createElement('div');
            card.className = 'journal-card';
            card.dataset.id = entry.id; // Use the entry's Firebase key
            card.dataset.journalId = entry.journalId; // Store journalId for opening
            // Use linkifyHtml to make links clickable and ensure HTML is clean
            const bodyHtml = linkifyHtml(entry.text);

            // Backward compatibility: If an old imageUrl exists, prepend it to the body.
            // The new method embeds the image in the bodyHtml itself.
            const imageHtml = entry.imageUrl ? `<img src="${entry.imageUrl}" class="entry-image">` : '';

            card.innerHTML = `
                ${showJournalName ? `<div class="journal-name-indicator">${entry.journalName}</div>` : ''}
                <div class="metadata">${formatISODateForDisplay(entry.date)}</div>
                ${imageHtml}
                <div class="body-text" dir="auto">${bodyHtml}</div>
            `;
            container.appendChild(card);
        });
    }

    function renderJournalsList(journals) {
        const container = document.getElementById('journals-list-container');
        container.innerHTML = '';
        journals.forEach(journal => {
            const wrapper = document.createElement('div');
            wrapper.className = 'journal-list-item-wrapper';

            const item = document.createElement('div');
            item.className = 'journal-list-item';
            item.dataset.id = journal.id;

            if (journal.type === 'folder') {
                item.classList.add('folder');
            }

            const iconHTML = journal.icon ? `<i data-lucide="${journal.icon}" class="journal-icon"></i>` : '';
            const nameHTML = `<span class="journal-name">${journal.name}</span>`;

            item.innerHTML = iconHTML + nameHTML;

            const deleteBtn = document.createElement('button');
            deleteBtn.className = 'delete-journal-btn';
            deleteBtn.innerHTML = '<i data-lucide="trash-2"></i>';
            deleteBtn.dataset.id = journal.id;

            const editBtn = document.createElement('button');
            editBtn.className = 'edit-journal-btn';
            editBtn.innerHTML = '<i data-lucide="pencil"></i>';
            editBtn.dataset.id = journal.id;

            wrapper.appendChild(item);
            wrapper.appendChild(deleteBtn);
            wrapper.appendChild(editBtn);
            container.appendChild(wrapper);
        });

        // After adding all items, call Lucide to render the icons
        lucide.createIcons();
    }

    function renderEmotionJournalView(journal) {
        journalFeed.innerHTML = ''; // Clear the feed

        const textEntryDates = journal.entries ? Object.values(journal.entries).map(e => new Date(e.date)) : [];
        const emojiEntryDates = journal.emojis ? Object.keys(journal.emojis).map(d => new Date(d)) : [];

        const allEntryDates = [...textEntryDates, ...emojiEntryDates];
        allEntryDates.sort((a, b) => a - b);

        const startDate = allEntryDates.length > 0 ? new Date(allEntryDates[0]) : new Date();
        startDate.setHours(0, 0, 0, 0);

        const today = new Date();
        today.setHours(0, 0, 0, 0);

        let allDates = [];
        let currentDate = new Date(startDate);

        while (currentDate <= today) {
            allDates.push(new Date(currentDate));
            currentDate.setDate(currentDate.getDate() + 1);
        }
        allDates.reverse();

        const savedEmojis = journal.emojis || {};

        const datesByMonth = allDates.reduce((acc, date) => {
            const monthYear = date.toLocaleDateString('he-IL', { month: 'long', year: 'numeric' });
            if (!acc[monthYear]) {
                acc[monthYear] = [];
            }
            acc[monthYear].push(date);
            return acc;
        }, {});

        for (const monthYear in datesByMonth) {
            const monthHeader = document.createElement('h2');
            monthHeader.className = 'month-header';
            monthHeader.textContent = monthYear;
            journalFeed.appendChild(monthHeader);

            const gridContainer = document.createElement('div');
            gridContainer.className = 'emotion-grid';
            journalFeed.appendChild(gridContainer);

            const dates = datesByMonth[monthYear];
            dates.forEach(date => {
                const dateString = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
                const selectedEmoji = savedEmojis[dateString] || '⚪';

                const dayCard = document.createElement('div');
                dayCard.className = 'emotion-day-card';
                dayCard.dataset.date = dateString;

                const dayOfWeek = date.toLocaleDateString('he-IL', { weekday: 'short' });
                const dayOfMonth = date.getDate();

                dayCard.innerHTML = `
                    <div class="emotion-date-header">
                        <span class="day-of-week">${dayOfWeek}</span>
                        <span class="day-of-month">${dayOfMonth}</span>
                    </div>
                    <div class="emotion-emoji-display">${selectedEmoji}</div>
                `;
                gridContainer.appendChild(dayCard);
            });
        }
    }

    // --- Screen Navigation ---
    function showTimelineView(journalId, pushState = true) {
        appData.currentJournalId = journalId;
        const journal = appData.journals.find(j => j.id === journalId);
        if (!journal) return;
        feedScope = journalId;

        if (pushState) {
            history.pushState({ view: 'timeline', journalId: journalId }, '', `#journal-${journalId}`);
        }

        mainTitle.textContent = journal.name;
        document.getElementById('search-input').value = '';

        const timelineHeader = document.querySelector('#timeline-view .timeline-top-bar');
        const existingGraphBtn = document.getElementById('show-graph-btn');
        if (existingGraphBtn) existingGraphBtn.remove();
        const existingSpacer = timelineHeader.querySelector('.spacer');
        if (existingSpacer) existingSpacer.remove();

        if (journal.type === 'graph') {
            const graphBtn = document.createElement('button');
            graphBtn.id = 'show-graph-btn';
            graphBtn.innerHTML = '<i class="fas fa-chart-line"></i>';

            const spacer = document.createElement('div');
            spacer.className = 'spacer';
            spacer.style.flexGrow = '1';

            const searchBtn = document.getElementById('search-toggle-btn');
            const backBtn = document.getElementById('back-to-journals-btn');

            backBtn.after(spacer);
            searchBtn.before(graphBtn);
        }

        if (journal.type === 'emotion') {
            renderEmotionJournalView(journal);
            fab.style.display = 'none';
        } else {
            const entriesArray = journal.entries
                ? Object.keys(journal.entries).map(key => ({ id: key, journalId: journal.id, ...journal.entries[key] }))
                : [];
            entriesArray.sort((a, b) => new Date(b.date) - new Date(a.date));

            renderJournalFeed(entriesArray);
            fab.style.display = 'block';
        }
        hideAllViews();
        timelineView.style.display = 'block';
        timelineView.scrollTop = 0;
    }

    function showJournalsListView(folderId = null, pushState = true) {
        appData.currentJournalId = null;
        appData.currentFolderId = folderId;

        if (pushState) {
            const urlHash = folderId ? `#folder-${folderId}` : '#home';
            history.pushState({ view: 'list', folderId: folderId }, '', urlHash);
        }

        hideAllViews();
        fab.style.display = 'none'; // Ensure the timeline FAB is hidden

        const emptyStateContainer = document.getElementById('empty-state-container');
        const addJournalFab = document.getElementById('add-journal-fab');
        const backToParentFolderBtn = document.getElementById('back-to-parent-folder-btn');

        // Critical fix: Firebase doesn't store null, so root items have an undefined parentId.
        // This filter handles both null (for new items) and undefined (from Firebase).
        const journalsInCurrentFolder = appData.journals.filter(j => {
            if (folderId === null) {
                return !j.parentId;
            }
            return j.parentId === folderId;
        });

        // Corrected empty state logic
        if (appData.journals.length === 0) {
            // This is the true empty state: no journals exist anywhere.
            emptyStateContainer.style.display = 'block';
            journalsListView.style.display = 'none';
            addJournalFab.style.display = 'none';
            backToParentFolderBtn.style.display = 'none';
        } else {
            // Journals exist, so show the list view, even if this folder is empty.
            emptyStateContainer.style.display = 'none';
            journalsListView.style.display = 'block';
            addJournalFab.style.display = 'block';
            renderJournalsList(journalsInCurrentFolder);
        }

        if (folderId) {
            const parentFolder = appData.journals.find(j => j.id === folderId);
            backToParentFolderBtn.style.display = 'block';
            // Store the parent's ID to navigate back to it.
            backToParentFolderBtn.dataset.parentId = parentFolder ? parentFolder.parentId : '';
            if (lockAppBtn) lockAppBtn.style.display = 'none'; // Hide lock button in folder
        } else {
            backToParentFolderBtn.style.display = 'none';
            if (lockAppBtn) lockAppBtn.style.display = 'block'; // Show lock button in root
        }
    }

    function showInsightsView(pushState = true) {
        if (pushState) {
            history.pushState({ view: 'insights' }, '', '#insights');
        }
        insightsChart.selectedYear = new Date().getFullYear();
        insightsChart.allTime = true;
        const stats = calculateInsights();
        renderInsightsDetailView(stats);
        renderCalendar(calendarDate);
        hideAllViews();
        insightsView.style.display = 'block';
    }

    // --- Graph View Logic ---
    function parseWeightData(journal) {
        if (!journal || !journal.entries) return [];

        const entriesArray = Object.values(journal.entries);

        let data = entriesArray.map(entry => {
            const cleanText = entry.text.replace(/<[^>]*>?/gm, '').trim();
            const isNumeric = /^\d+(\.\d+)?$/.test(cleanText);

            if (isNumeric) {
                return {
                    x: new Date(entry.date),
                    y: parseFloat(cleanText)
                };
            }

            const match = cleanText.match(/(\d+(\.\d+)?)/);
            if (match) {
                return {
                    x: new Date(entry.date),
                    y: parseFloat(match[1])
                };
            }
            return null;
        }).filter(item => item !== null);

        data.sort((a, b) => a.x - b.x);

        return data;
    }

    function renderWeightChart(data, range = '1m') {
        const box = document.getElementById('weight-chart');
        const months = { '1m': 1, '3m': 3, '6m': 6, '1y': 12 }[range];
        const from = new Date(0);
        if (months) { from.setTime(Date.now()); from.setMonth(from.getMonth() - months); }
        // smoothed trend: daily noise matters less than direction
        let avg;
        const points = data.map(d => ({ ...d, t: (avg = avg === undefined ? d.y : avg + 0.25 * (d.y - avg)) })).filter(d => d.x >= from);
        if (!points.length) { box.innerHTML = '<p class="lv-w-empty">אין שקילות בטווח הזה</p>'; return; }

        const W = 340, H = 220, P = 12;
        const ys = points.flatMap(p => [p.y, p.t]);
        const min = Math.min(...ys) - 0.3, max = Math.max(...ys) + 0.3;
        const t0 = +points[0].x, span = (+points[points.length - 1].x - t0) || 1;
        const X = p => points.length === 1 ? W / 2 : P + (p.x - t0) / span * (W - 2 * P);
        const Y = v => P + (max - v) / (max - min) * (H - 2 * P);
        const line = points.map((p, i) => `${i ? 'L' : 'M'}${X(p).toFixed(1)} ${Y(p.t).toFixed(1)}`).join('');
        const day = d => d.toLocaleDateString('he-IL', { day: 'numeric', month: 'short' });
        const diff = points[points.length - 1].y - points[0].y;
        const summary = points.length < 2 ? day(points[0].x) : `${Math.abs(diff) < 0.05 ? 'ללא שינוי' : `${diff > 0 ? 'עלייה' : 'ירידה'} של ${Math.abs(diff).toFixed(1)} ק״ג`} מאז ${day(points[0].x)}`;

        box.innerHTML = `<div class="lv-w-head"><b></b><span></span></div>
            <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="גרף משקל">
                <path class="area" d="${line}L${X(points[points.length - 1])} ${H}L${X(points[0])} ${H}Z"/>
                ${points.map(p => `<circle cx="${X(p)}" cy="${Y(p.y)}" r="2.5"/>`).join('')}
                <path class="trend" d="${line}"/>
                <line y1="0" y2="${H}" hidden/><circle class="pick" r="6"/>
            </svg>
            <div class="lv-w-foot"><span>${day(points[0].x)}</span><span>${day(points[points.length - 1].x)}</span></div>`;

        const svg = box.querySelector('svg'), rule = svg.querySelector('line'), pick = svg.querySelector('.pick');
        const show = (p, scrubbing) => {
            box.querySelector('b').textContent = p.y.toFixed(1);
            box.querySelector('.lv-w-head span').textContent = scrubbing ? day(p.x) : summary;
            pick.setAttribute('cx', X(p)); pick.setAttribute('cy', Y(p.y));
            rule.setAttribute('x1', X(p)); rule.setAttribute('x2', X(p));
            rule.toggleAttribute('hidden', !scrubbing);
        };
        const last = points[points.length - 1];
        const scrub = (e) => {
            const r = svg.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * W;
            show(points.reduce((a, b) => Math.abs(X(b) - x) < Math.abs(X(a) - x) ? b : a), true);
        };
        svg.onpointerdown = (e) => { svg.setPointerCapture(e.pointerId); scrub(e); };
        svg.onpointermove = (e) => { if (svg.hasPointerCapture(e.pointerId)) scrub(e); };
        show(last, false);
    }

    function showGraphView(pushState = true) {
        window.scrollTo(0, 0);
        const journal = appData.journals.find(j => j.id === appData.currentJournalId);
        if (!journal || journal.type !== 'graph') return;

        if (pushState) {
            history.pushState({ view: 'graph', journalId: appData.currentJournalId }, '', `#graph-${appData.currentJournalId}`);
        }

        hideAllViews();
        graphView.style.display = 'block';

        const data = parseWeightData(journal);
        renderWeightChart(data, '1m');
    }

    // --- Composer Logic ---
    function populateComposerView(entry = null, mode = 'edit') {
        const isEditing = mode === 'edit';
        const isNewEntry = entry === null;
        const journal = appData.journals.find(j => j.id === appData.currentJournalId);
        const isWeightJournal = journal && journal.type === 'graph';

        let weightAdjusterHTML = '';
        if (isNewEntry && isWeightJournal) {
            weightAdjusterHTML = `
            <div class="weight-adjuster">
                <button id="weight-minus-btn" class="weight-btn">-</button>
                <span id="weight-display">--.-</span>
                <button id="weight-plus-btn" class="weight-btn">+</button>
            </div>
            `;
        }

        composerView.innerHTML = `
            <div class="composer-header">
                <button id="close-cancel-btn">${isEditing && !isNewEntry ? 'ביטול' : 'סגור'}</button>
                <div>
                    ${!isEditing && !isNewEntry ? '<button id="copy-all-btn">העתק הכל</button>' : ''}
                    ${!isEditing && !isNewEntry ? '<button id="edit-btn">ערוך</button>' : ''}
                    ${isEditing ? `<button id="save-btn">${isNewEntry ? 'סיום' : 'שמור'}</button>` : ''}
                </div>
            </div>
            <div class="composer-content">
                <div class="composer-metadata">
                    <input type="text" id="entry-title" placeholder="${isEditing ? 'כותרת' : ''}" dir="rtl" ${!isEditing ? 'disabled' : ''}>
                    <div id="date-container"></div>
                </div>
                ${weightAdjusterHTML}
                <div id="entry-textarea" ${isEditing ? 'contenteditable="true"' : ''} placeholder="התחל לכתוב..." dir="rtl"></div>
            </div>
            <div class="composer-toolbar" style="display: ${isEditing ? 'flex' : 'none'};">
                <button id="delete-entry-btn" class="toolbar-btn destructive" title="מחק רשומה">
                    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="feather feather-trash-2"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path><line x1="10" y1="11" x2="10" y2="17"></line><line x1="14" y1="11" x2="14" y2="17"></line></svg>
                </button>
                <button id="add-image-btn" class="toolbar-btn" title="הוסף תמונה">
                    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="feather feather-image"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect><circle cx="8.5" cy="8.5" r="1.5"></circle><polyline points="21 15 16 10 5 21"></polyline></svg>
                </button>
                <button id="add-checklist-btn" class="toolbar-btn" title="הוסף צ'קליסט">
                    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="feather feather-check-square"><polyline points="9 11 12 14 22 4"></polyline><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"></path></svg>
                </button>
            </div>
        `;

        const titleInput = document.getElementById('entry-title');
        const textInput = document.getElementById('entry-textarea');
        const dateContainer = document.getElementById('date-container');

        if (isEditing) {
            dateContainer.innerHTML = `<input type="datetime-local" id="entry-date">`;
        }

        const dateInput = document.getElementById('entry-date');

        if (entry) {
            const tempDiv = document.createElement('div');
            tempDiv.innerHTML = entry.text;

            const strongTag = tempDiv.querySelector('strong');
            if (strongTag && tempDiv.firstChild.nodeName === 'STRONG') {
                titleInput.value = strongTag.textContent;
                strongTag.remove();
                if (tempDiv.firstChild.nodeName === 'BR') {
                    tempDiv.firstChild.remove();
                }
            } else {
                titleInput.value = '';
            }

            textInput.innerHTML = linkifyHtml(tempDiv.innerHTML);

            if (isEditing) {
                dateInput.value = formatISOForInput(entry.date);
            } else {
                dateContainer.innerHTML = `<p class="date-display">${formatDateForComposerView(entry.date)}</p>`;
                // We no longer disable checkboxes in view mode to allow interaction
                // textInput.querySelectorAll('input[type="checkbox"]').forEach(cb => cb.disabled = true);
            }
        } else { // New entry
            dateInput.value = formatISOForInput(new Date().toISOString());
            if (journal && (journal.type === 'template' || journal.type === 'questions') && journal.template) {
                const templateLines = journal.template.split('\n').filter(line => line.trim() !== '');
                let contentHtml = '';
                if (journal.type === 'template') {
                    const now = Date.now();
                    contentHtml = templateLines.map((line, index) => {
                        const itemId = `checklist-item-${now}-${index}`;
                        return `<div class="checklist-item" dir="auto"><input type="checkbox" id="${itemId}"><label for="${itemId}">${line.trim()}</label></div>`;
                    }).join('');
                    contentHtml += '<div>&nbsp;</div>'; // Add space to continue typing
                } else { // It's a 'questions' journal
                    contentHtml = templateLines.map(line => {
                        const question = line.trim().replace(/</g, "&lt;").replace(/>/g, "&gt;");
                        return `<div class="question-item"><div class="question-text">${question}</div><div class="answer-text" contenteditable="true" placeholder="התשובה שלך..."></div></div>`;
                    }).join('');
                }
                textInput.innerHTML = contentHtml;
            } else if (journal && journal.type === 'questions_365') {
                const question = dailyQuestion().trim().replace(/</g, "&lt;").replace(/>/g, "&gt;");
                const contentHtml = `<div class="question-item"><div class="question-text">${question}</div><div class="answer-text" contenteditable="true" placeholder="התשובה שלך..."></div></div>`;
                textInput.innerHTML = contentHtml;
            }
        }

        if (isNewEntry && isWeightJournal) {
            const weightDisplay = document.getElementById('weight-display');
            const data = parseWeightData(journal);
            let lastWeight = data.length > 0 ? data[data.length - 1].y : 70.0; // Default if no entries

            const updateWeight = (newWeight) => {
                lastWeight = newWeight;
                const formattedWeight = newWeight.toFixed(1);
                weightDisplay.textContent = formattedWeight;
                textInput.innerHTML = formattedWeight; // Update the main text area
            };

            updateWeight(lastWeight);

            document.getElementById('weight-plus-btn').addEventListener('click', () => updateWeight(lastWeight + 0.1));
            document.getElementById('weight-minus-btn').addEventListener('click', () => updateWeight(lastWeight - 0.1));
        }


        if (isEditing) {
            initialEntryState = {
                title: titleInput.value,
                html: textInput.innerHTML,
                date: dateInput.value,
            };
        } else {
            initialEntryState = null;
        }

        // Scroll the composer's content area to the top, not the whole window
        const composerContent = composerView.querySelector('.composer-content');
        if (composerContent) {
            composerContent.scrollTop = 0;
        }

        // Backward compatibility for old entries with imageUrl
        if (entry && entry.imageUrl) {
            currentImageURL = entry.imageUrl;
            const container = document.createElement('div');
            container.className = 'image-preview-container';
            container.setAttribute('contenteditable', 'false');
            container.style.position = 'relative';
            container.style.display = 'inline-block';

            const img = document.createElement('img');
            img.src = entry.imageUrl;
            img.style.maxWidth = '100%';
            img.style.display = 'block';
            img.style.borderRadius = '8px';
            img.style.marginTop = '10px';
            container.appendChild(img);

            if (isEditing) {
                const deleteBtn = document.createElement('button');
                deleteBtn.innerHTML = '<i data-lucide="x"></i>';
                deleteBtn.className = 'delete-image-btn';
                deleteBtn.setAttribute('title', 'Remove Image');
                // Style is applied via CSS for consistency
                container.appendChild(deleteBtn);
            }

            textInput.insertBefore(container, textInput.firstChild);
            lucide.createIcons(); // Render the icon for legacy images
        } else {
            currentImageURL = null;
        }

        // Draft: kept on this device until the entry is saved or discarded
        const draftKey = `luna_draft_${appData.currentUser.uid}_${appData.currentJournalId}_${entry ? entry.id : 'new'}`;
        const dropDraft = () => localStorage.removeItem(draftKey);
        composerView.oninput = null;
        if (isEditing) {
            try {
                const draft = JSON.parse(localStorage.getItem(draftKey));
                if (draft) {
                    titleInput.value = draft.title;
                    textInput.innerHTML = draft.html;
                    dateInput.value = draft.date;
                    showToast('שוחזרה טיוטה שלא נשמרה');
                }
            } catch (e) { dropDraft(); }
            composerView.oninput = () => {
                try {
                    localStorage.setItem(draftKey, JSON.stringify({ title: titleInput.value, html: textInput.innerHTML, date: dateInput.value }));
                } catch (e) { /* storage full (large images) */ }
            };
        }

        document.getElementById('close-cancel-btn').addEventListener('click', () => {
            if (isEditing && initialEntryState) {
                const currentState = {
                    title: document.getElementById('entry-title').value,
                    html: textInput.innerHTML,
                    date: document.getElementById('entry-date').value,
                };
                const hasChanged =
                    currentState.title !== initialEntryState.title ||
                    currentState.html !== initialEntryState.html ||
                    currentState.date !== initialEntryState.date;
                if (hasChanged) {
                    showConfirmModal('שינויים לא נשמרו', 'האם את/ה בטוח/ה שברצונך לצאת ללא שמירה?', () => {
                        dropDraft();
                        composerView.classList.remove('visible');
                        currentImageURL = null;
                    });
                    return;
                }
            }
            composerView.classList.remove('visible');
            currentImageURL = null;
        });

        const editBtn = document.getElementById('edit-btn');
        if (editBtn) {
            editBtn.addEventListener('click', () => populateComposerView(entry, 'edit'));
        }

        const copyAllBtn = document.getElementById('copy-all-btn');
        if (copyAllBtn) {
            copyAllBtn.addEventListener('click', () => {
                const title = titleInput.value;
                // Use innerText to preserve visible formatting (newlines, etc.)
                const fullText = (title ? title + '\n\n' : '') + textInput.innerText;
                navigator.clipboard.writeText(fullText.trim()).then(() => {
                    showToast('הטקסט הועתק בהצלחה');
                });
            });
        }

        const saveBtn = document.getElementById('save-btn');
        if (saveBtn) {
            saveBtn.addEventListener('click', () => {
                // Manually sync checkbox state to the DOM before saving
                const checkboxes = textInput.querySelectorAll('input[type="checkbox"]');
                checkboxes.forEach(cb => {
                    if (cb.checked) {
                        cb.setAttribute('checked', 'checked');
                    } else {
                        cb.removeAttribute('checked');
                    }
                });

                const title = titleInput.value;
                const bodyHtml = textInput.innerHTML;
                const dateValue = dateInput.value;

                if (bodyHtml.trim() === '' && title.trim() === '') return;

                const newEntryText = (title ? `<strong>${title}</strong><br>` : '') + bodyHtml;
                const newEntryDate = new Date(dateValue).toISOString();

                // The `imageUrl` property is now legacy. By setting it to null on every save,
                // we ensure that old entries are migrated to the new embedded-image format
                // upon their first edit, preventing image duplication.
                const entryData = { date: newEntryDate, text: newEntryText, imageUrl: null };

                const journalEntriesRef = journalsRef.child(appData.currentJournalId).child('entries');

                if (isNewEntry) {
                    const asked = textInput.querySelector('.question-text');
                    if (asked && textInput.querySelector('.answer-text')?.textContent.trim()) window.lunaThen?.(asked.textContent.trim());
                    journalEntriesRef.push(entryData).then(() => {
                        dropDraft();
                        showToast('הרשומה נשמרה בהצלחה');
                    });
                } else {
                    journalEntriesRef.child(currentlyEditingEntryId).update(entryData).then(() => {
                        dropDraft();
                        showToast('הרשומה עודכנה בהצלחה');
                    });
                }

                composerView.classList.remove('visible');
            });
        }

        // Handlers attached for both Edit and View modes (for interactivity)

        // Centralized click handler for the text editor
        textInput.addEventListener('click', (e) => {
            // Handle delete image button clicks (Edit mode only)
            const deleteBtn = e.target.closest('.delete-image-btn');
            if (isEditing && deleteBtn) {
                showConfirmModal('מחיקת תמונה', 'האם את/ה בטוח/ה שברצונך למחוק את התמונה?', () => {
                    const imageContainer = deleteBtn.closest('.image-preview-container');
                    if (imageContainer) {
                        // The image container is wrapped in a contenteditable="false" div
                        const wrap = imageContainer.parentElement;
                        (wrap === textInput ? imageContainer : wrap).remove();
                    }
                    // Since this handles legacy images too, check if we need to clear the old URL
                    if (currentImageURL) {
                        currentImageURL = null;
                    }
                });
                return; // Stop processing after handling the delete
            }

            // Handle checklist item clicks manually.
            // In a contenteditable element, clicking a label for a checkbox is often swallowed
            // or treated as a caret positioning event by the browser/OS (especially mobile).
            // We force the toggle here to ensure consistent behavior.
            const label = e.target.closest('.checklist-item label');
            if (label) {
                e.preventDefault();
                e.stopPropagation();

                const inputId = label.getAttribute('for');
                if (inputId) {
                    const checkbox = textInput.querySelector(`#${inputId}`);
                    if (checkbox) {
                        // 1. Toggle the property (updates UI visual state via CSS)
                        checkbox.checked = !checkbox.checked;

                        // 2. Sync the attribute (ensures state is saved in innerHTML)
                        if (checkbox.checked) {
                            checkbox.setAttribute('checked', 'checked');
                        } else {
                            checkbox.removeAttribute('checked');
                        }

                        // 3. Trigger change event manually to ensure listeners fire (important for the listener below)
                        checkbox.dispatchEvent(new Event('change', { bubbles: true }));
                    }
                }
            }
        });

        // Handle checklist state updates within the composer.
        // We rely on native behavior for the toggle, but we must manually sync
        // the 'checked' attribute to the DOM so that it persists when saved (innerHTML).
        textInput.addEventListener('change', (e) => {
            if (e.target.matches('input[type="checkbox"]')) {
                if (e.target.checked) {
                    e.target.setAttribute('checked', 'checked');
                } else {
                    e.target.removeAttribute('checked');
                }

                // If in VIEW mode, save changes immediately to Firebase
                if (!isEditing && entry && journalsRef) {
                    const newHtml = textInput.innerHTML;
                    journalsRef.child(appData.currentJournalId).child('entries').child(entry.id).update({ text: (titleInput.value ? `<strong>${titleInput.value}</strong><br>` : '') + newHtml, imageUrl: null });
                }
            }
        });

        if (isEditing) {
            const addChecklistBtn = document.getElementById('add-checklist-btn');
            const addImageBtn = document.getElementById('add-image-btn');
            const deleteBtn = document.getElementById('delete-entry-btn');

            addImageBtn.addEventListener('click', () => {
                document.getElementById('image-upload-input').click();
            });

            // Live Link Detection
            textInput.addEventListener('input', (e) => {
                // We check on input to handle space, enter, or paste that results in a URL
                if (e.data === ' ' || e.inputType === 'insertParagraph' || e.inputType === 'insertLineBreak') {
                    const selection = window.getSelection();
                    if (!selection.rangeCount) return;
                    const range = selection.getRangeAt(0);
                    const node = range.startContainer;

                    // Only check text nodes
                    if (node.nodeType === Node.TEXT_NODE) {
                        const text = node.textContent;
                        // Regex to find a URL at the end of the text (before the space we just typed)
                        // This is a simple heuristic: http/https + non-whitespace, ending before the cursor
                        const match = text.match(/(https?:\/\/[^\s]+)\s$/);

                        if (match) {
                            const url = match[1];
                            const startOffset = match.index;
                            const endOffset = match.index + url.length;

                            // Check if already linked (parent is A tag)
                            if (node.parentNode.tagName === 'A') return;

                            // Create a range for the URL
                            const urlRange = document.createRange();
                            urlRange.setStart(node, startOffset);
                            urlRange.setEnd(node, endOffset);

                            // Select it
                            selection.removeAllRanges();
                            selection.addRange(urlRange);

                            // Linkify
                            document.execCommand('createLink', false, url);

                            // The execCommand might split the text node. We need to reset the cursor to the end.
                            // However, 'createLink' usually keeps selection on the link.
                            // We want to move cursor AFTER the link + the space.

                            selection.collapseToEnd();
                            // Ensure the space is preserved and we are out of the anchor?
                            // execCommand might include the trailing space in the link if we selected it.
                            // My regex included the space `\s$` in match[0] but `url` is match[1].
                            // I set range end to `endOffset` which is end of URL, excluding space.
                            // So the space is AFTER the link. Correct.
                        }
                    }
                }
            });

            textInput.addEventListener('paste', (e) => {
                e.preventDefault();
                const pastedHtml = e.clipboardData.getData('text/html');
                const pastedText = e.clipboardData.getData('text/plain');

                if (pastedHtml && pastedHtml.length > 0) {
                    const sanitized = sanitizeHtml(pastedHtml);
                    document.execCommand('insertHTML', false, sanitized);
                } else if (pastedText && pastedText.length > 0) {
                    // Wrap plain text lines in divs with dir="auto" for better BiDi support
                    const lines = pastedText.split(/\r?\n/);
                    let htmlToInsert = '';
                    lines.forEach(line => {
                         if (line.trim() === '') {
                             htmlToInsert += '<div><br></div>';
                         } else {
                             const tempDiv = document.createElement('div');
                             tempDiv.textContent = line;
                             htmlToInsert += `<div dir="auto">${tempDiv.innerHTML}</div>`;
                         }
                    });
                    document.execCommand('insertHTML', false, htmlToInsert);
                }
            });

            textInput.addEventListener('keydown', (e) => {
                if (e.key === 'Enter') {
                    const selection = window.getSelection();
                    const range = selection.getRangeAt(0);
                    const currentNode = range.startContainer;
                    const parentDiv = currentNode.nodeType === 3 ? currentNode.parentNode : currentNode;

                    if (parentDiv.classList.contains('checklist-item') || parentDiv.closest('.checklist-item')) {
                        e.preventDefault();
                        const newChecklistItem = document.createElement('div');
                        const inputId = `checklist-item-${Date.now()}`;
                        newChecklistItem.className = 'checklist-item';
                        newChecklistItem.setAttribute('dir', 'rtl');
                        newChecklistItem.innerHTML = `<input type="checkbox" id="${inputId}"><label for="${inputId}">&nbsp;</label>`;

                        const container = parentDiv.closest('.checklist-item') || parentDiv;
                        container.after(newChecklistItem);

                        const label = newChecklistItem.querySelector('label');
                        label.setAttribute('contenteditable', 'true');
                        label.focus();
                        const newRange = document.createRange();
                        newRange.selectNodeContents(label);
                        selection.removeAllRanges();
                        selection.addRange(newRange);
                    }
                }
            });

            addChecklistBtn.addEventListener('click', () => {
                const textInput = document.getElementById('entry-textarea');
                textInput.focus();
                const inputId = `checklist-item-${Date.now()}`;
                const htmlToInsert = `<div class="checklist-item" dir="rtl"><input type="checkbox" id="${inputId}"><label for="${inputId}" contenteditable="true">&nbsp;</label></div>`;
                document.execCommand('insertHTML', false, htmlToInsert);
            });

            deleteBtn.addEventListener('click', () => {
                if (isNewEntry) {
                    dropDraft();
                    composerView.classList.remove('visible');
                    return;
                }
                showConfirmModal('מחיקת רשומה', 'האם את/ה בטוח/ה שברצונך למחוק את הרשומה?', () => {
                    if (currentlyEditingEntryId) {
                        journalsRef.child(appData.currentJournalId).child('entries').child(currentlyEditingEntryId).remove();
                        dropDraft();
                        composerView.classList.remove('visible');
                    }
                });
            });
        }
    }

    function showEmojiPicker(date) {
        const modal = document.getElementById('emoji-picker-modal');
        const optionsContainer = document.getElementById('emoji-options-container');
        optionsContainer.innerHTML = '';

        const journal = appData.journals.find(j => j.id === appData.currentJournalId);
        if (!journal) return;

        const emojiSet = EMOTION_SETS[journal.subtype] || [];

        emojiSet.forEach(emoji => {
            const button = document.createElement('button');
            button.className = 'emoji-option-btn';
            button.textContent = emoji;
            button.addEventListener('click', () => {
                const journalId = appData.currentJournalId;
                if (journalId) {
                    const emojiRef = journalsRef.child(journalId).child('emojis').child(date);
                    if (emoji === '⚪') {
                        emojiRef.remove();
                    } else {
                        emojiRef.set(emoji);
                    }
                }
                modal.style.display = 'none';
            });
            optionsContainer.appendChild(button);
        });

        modal.style.display = 'flex';
    }

    document.getElementById('cancel-emoji-picker-btn').addEventListener('click', () => {
        document.getElementById('emoji-picker-modal').style.display = 'none';
    });

    async function handleImageUpload(file) {
        if (!file) return;

        if (!file.type.startsWith('image/')) {
            showToast('Please select an image file.');
            return;
        }

        const softMaxSizeInMB = 2;
        const hardMaxSizeInMB = 10;

        if (file.size > hardMaxSizeInMB * 1024 * 1024) {
            showToast(`File is too large. Max size is ${hardMaxSizeInMB}MB.`);
            return;
        }

        if (file.size > softMaxSizeInMB * 1024 * 1024) {
            showToast('Image is large, compressing...');
        } else {
            showToast('Processing image...');
        }

        try {
            const base64String = await imageToBase64(file);

            const composerContent = document.querySelector('#composer-view .composer-content');
            if (!composerContent) return;

            const textarea = composerContent.querySelector('#entry-textarea');
            if (textarea) {
                textarea.focus();
                // Follow the established pattern of using execCommand to insert complex HTML
                // Make the container non-editable, and the image itself non-editable
                const htmlToInsert = `
                    <div contenteditable="false">
                        <div class="image-preview-container">
                            <img src="${base64String}" contenteditable="false">
                            <button class="delete-image-btn" title="Remove Image"><i data-lucide="x"></i></button>
                        </div>
                        <div><br></div>
                    </div>`;
                document.execCommand('insertHTML', false, htmlToInsert);
                lucide.createIcons(); // Render the new icon
            }

            showToast('Image added successfully');
        } catch (error) {
            console.error('Image to Base64 conversion failed:', error);
            showToast('Failed to process image.');
        }
    }

    document.getElementById('image-upload-input').addEventListener('change', (e) => {
        if (e.target.files && e.target.files[0]) {
            handleImageUpload(e.target.files[0]);
        }
    });

    // --- Insights Logic ---
    function calculateInsights() {
        const today = new Date();
        const currentMonth = today.getMonth();
        const currentYear = today.getFullYear();

        const stats = {
            byYear: {},
            allTime: { entries: 0, words: 0, days: new Set() },
            thisMonth: { entries: 0, words: 0, days: new Set() },
            thisYear: { entries: 0, words: 0, days: new Set() },
        };

        appData.journals.forEach(journal => {
            if (!journal.entries) return;
            Object.values(journal.entries).forEach(entry => {
                const date = new Date(entry.date);
                const year = date.getFullYear();
                const month = date.getMonth();
                const day = localDay(date);
                const wordCount = countWords(entry.text);

                if (!stats.byYear[year]) {
                    stats.byYear[year] = {
                        totalEntries: 0,
                        totalWords: 0,
                        totalDays: new Set(),
                        byMonth: Array(12).fill(0).map(() => ({ entries: 0, words: 0, days: new Set() })),
                    };
                }

                stats.byYear[year].totalEntries++;
                stats.byYear[year].totalWords += wordCount;
                stats.byYear[year].totalDays.add(day);
                stats.byYear[year].byMonth[month].entries++;
                stats.byYear[year].byMonth[month].words += wordCount;
                stats.byYear[year].byMonth[month].days.add(day);

                stats.allTime.entries++;
                stats.allTime.words += wordCount;
                stats.allTime.days.add(day);

                if (year === currentYear) {
                    stats.thisYear.entries++;
                    stats.thisYear.words += wordCount;
                    stats.thisYear.days.add(day);
                    if (month === currentMonth) {
                        stats.thisMonth.entries++;
                        stats.thisMonth.words += wordCount;
                        stats.thisMonth.days.add(day);
                    }
                }
            });
        });

        Object.keys(stats.byYear).forEach(year => {
            stats.byYear[year].totalDays = stats.byYear[year].totalDays.size;
            stats.byYear[year].byMonth.forEach(month => {
                month.days = month.days.size;
            });
        });

        stats.allTime.days = stats.allTime.days.size;
        stats.thisMonth.days = stats.thisMonth.days.size;
        stats.thisYear.days = stats.thisYear.days.size;

        return stats;
    }

    function renderInsightsWidget(stats) {
        const container = document.getElementById('insights-widget-container');
        container.innerHTML = `
            <div class="insights-widget">
                <div class="main-stat">
                    <div class="count">${stats.thisYear.entries}</div>
                    <div class="label">Entries This Year</div>
                </div>
                <div class="sub-stats">
                    <div class="stat-item">
                        <i class="fas fa-calendar-alt"></i>
                        <div class="text">
                            <div class="count">${stats.allTime.days}</div>
                            <div class="label">Days Journaled</div>
                        </div>
                    </div>
                    <div class="stat-item">
                        <i class="fas fa-quote-left"></i>
                        <div class="text">
                            <div class="count">${stats.allTime.words}</div>
                            <div class="label">Words All Time</div>
                        </div>
                    </div>
                </div>
            </div>
        `;
        container.querySelector('.insights-widget').addEventListener('click', showInsightsView);
    }

    function renderInsightsDetailView(stats) {
        renderMainStatContent(stats);
        renderExpandedStatContent(stats);
    }

    function renderMainStatContent(stats) {
        const entriesCardMain = document.querySelector('.stat-card[data-stat="entries"] .stat-card-main');
        const journaledCardMain = document.querySelector('.stat-card[data-stat="journaled"] .stat-card-main');
        const writtenCardMain = document.querySelector('.stat-card[data-stat="written"] .stat-card-main');

        const yearData = stats.byYear[insightsChart.selectedYear] || { totalEntries: 0 };
        const displayEntries = insightsChart.allTime ? stats.allTime.entries : yearData.totalEntries;
        const displayYear = insightsChart.allTime ? '' : insightsChart.selectedYear;

        entriesCardMain.innerHTML = `
            <div class="count">${displayEntries}</div>
            <div class="label">Entries ${displayYear}</div>
        `;

        journaledCardMain.innerHTML = `
            <div class="count">${stats.allTime.days}</div>
            <div class="label">Days</div>
        `;

        writtenCardMain.innerHTML = `
            <div class="count">${stats.allTime.words}</div>
            <div class="label">Words</div>
        `;
    }

    function renderExpandedStatContent(stats) {
        renderBarChart(stats);
        renderExpandedDetails(stats, 'journaled');
        renderExpandedDetails(stats, 'written');
    }

    function renderBarChart(stats) {
        const container = document.querySelector('.stat-card[data-stat="entries"] .stat-card-expanded');
        const allYears = [new Date().getFullYear(), ...Object.keys(stats.byYear).map(Number)].filter((v, i, a) => a.indexOf(v) === i).sort((a, b) => b - a);
        const currentYear = insightsChart.selectedYear;
        const yearData = stats.byYear[currentYear];

        let monthlyEntries = Array(12).fill(0);
        if (insightsChart.allTime) {
            allYears.forEach(year => {
                if (stats.byYear[year]) {
                    stats.byYear[year].byMonth.forEach((monthData, index) => {
                        monthlyEntries[index] += monthData.entries;
                    });
                }
            });
        } else if (yearData) {
            monthlyEntries = yearData.byMonth.map(m => m.entries);
        }

        const maxEntries = Math.max(...monthlyEntries, 1);

        const yearTabs = allYears.map(year =>
            `<button class="year-selector-tab ${!insightsChart.allTime && insightsChart.selectedYear === year ? 'active' : ''}" data-year="${year}">${year}</button>`
        ).join('');

        container.innerHTML = `
            <div class="year-selector-tabs">
                <button class="year-selector-tab ${insightsChart.allTime ? 'active' : ''}" data-year="all-time">All-time</button>
                ${yearTabs}
            </div>
            <div class="bar-chart-container">
                ${monthlyEntries.map(count => `<div class="bar-chart-bar" style="height: ${(count / maxEntries) * 100}%"></div>`).join('')}
            </div>
            <div class="bar-chart-labels">
                ${['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'].map(l => `<span>${l}</span>`).join('')}
            </div>
        `;

        const activeTab = container.querySelector('.year-selector-tab.active');
        if (activeTab) {
            setTimeout(() => {
                activeTab.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
            }, 50);
        }
    }

    function renderExpandedDetails(stats, type) {
        const container = document.querySelector(`.stat-card[data-stat="${type}"] .stat-card-expanded`);
        const data = (type === 'journaled')
            ? { thisMonth: stats.thisMonth.days, thisYear: stats.thisYear.days }
            : { thisMonth: stats.thisMonth.words, thisYear: stats.thisYear.words };

        container.innerHTML = `
            <div class="expanded-stat-details">
                <div class="expanded-stat-grid">
                     <div class="detail-stat">
                        <span class="count">${data.thisMonth}</span>
                        <span class="label">This Month</span>
                    </div>
                    <div class="detail-stat">
                        <span class="count">${data.thisYear}</span>
                        <span class="label">This Year</span>
                    </div>
                </div>
            </div>
        `;
    }

    function renderCalendar(date) {
        const grid = document.getElementById('calendar-grid');
        const monthYearDisplay = document.getElementById('month-year-display');
        grid.innerHTML = '';
        document.getElementById('entries-for-date-view').innerHTML = '';

        const year = date.getFullYear();
        const month = date.getMonth();
        monthYearDisplay.textContent = date.toLocaleDateString('he-IL', { month: 'long', year: 'numeric' });

        const firstDayOfMonth = new Date(year, month, 1).getDay();
        const daysInMonth = new Date(year, month + 1, 0).getDate();

        const entryDates = new Set();
        appData.journals.forEach(journal => {
            if (journal.entries) {
                Object.values(journal.entries).forEach(entry => {
                    entryDates.add(localDay(entry.date));
                });
            }
        });

        const dayNames = ['א', 'ב', 'ג', 'ד', 'ה', 'ו', 'ש'];
        dayNames.forEach(name => {
            const dayEl = document.createElement('div');
            dayEl.className = 'calendar-day day-name';
            dayEl.textContent = name;
            grid.appendChild(dayEl);
        });

        for (let i = 0; i < firstDayOfMonth; i++) {
            grid.appendChild(document.createElement('div'));
        }

        for (let i = 1; i <= daysInMonth; i++) {
            const dayEl = document.createElement('div');
            dayEl.className = 'calendar-day is-clickable';
            dayEl.textContent = i;
            const dateString = `${year}-${String(month + 1).padStart(2, '0')}-${String(i).padStart(2, '0')}`;

            if (entryDates.has(dateString)) {
                dayEl.classList.add('has-entry');
            }

            dayEl.addEventListener('click', () => {
                document.querySelectorAll('.calendar-day.is-selected').forEach(el => el.classList.remove('is-selected'));
                dayEl.classList.add('is-selected');
                renderEntriesForDate(dateString);
            });

            grid.appendChild(dayEl);
        }
    }

    function renderEntriesForDate(dateString) {
        const container = document.getElementById('entries-for-date-view');
        let entriesForDate = [];
        appData.journals.forEach(journal => {
            if(journal.entries) {
                Object.keys(journal.entries).forEach(key => {
                    const entry = journal.entries[key];
                    if (localDay(entry.date) === dateString) {
                        entriesForDate.push({
                            id: key,
                            journalId: journal.id,
                            journalName: journal.name,
                            ...entry
                        });
                    }
                });
            }
            // Find emoji for the date for any emotion-based journal
            if (journal.type === 'emotion' && journal.emojis && journal.emojis[dateString]) {
                entriesForDate.push({
                    id: `emoji-${dateString}-${journal.id}`,
                    journalId: journal.id,
                    journalName: journal.name,
                    date: new Date(dateString + "T12:00:00Z").toISOString(), // Consistent with timeline view
                    text: journal.emojis[dateString]
                });
            }
        });
        entriesForDate.sort((a, b) => new Date(b.date) - new Date(a.date));
        renderJournalFeed(entriesForDate, true, container);
    }

    // --- Global Event Listeners ---

    // History API: Handle back button navigation
    window.addEventListener('popstate', (event) => {
        if (!appData.currentUser || pinView.style.display === 'flex' || pinSetupView.style.display === 'flex') return;
        const state = event.state;

        // Ensure composer is closed when navigating back
        if (composerView.classList.contains('visible')) {
            composerView.classList.remove('visible');
        }

        if (!state) {
            // If state is null, it usually means we are at the initial load state, which we treat as the main list
            showJournalsListView(null, false);
            return;
        }

        switch (state.view) {
            case 'list':
                showJournalsListView(state.folderId, false);
                break;
            case 'timeline':
                showTimelineView(state.journalId, false);
                break;
            case 'insights':
                showInsightsView(false);
                break;
            case 'graph':
                appData.currentJournalId = state.journalId; // Ensure context is set
                showGraphView(false);
                break;
            case 'all-entries':
                showAllEntriesView(false);
                break;
            case 'composer':
                // If we moved forward to 'composer' state, open it
                if (!composerView.classList.contains('visible')) {
                     currentlyEditingEntryId = null;
                     populateComposerView(null, 'edit');
                     composerView.classList.add('visible');
                }
                break;
            default:
                showJournalsListView(null, false);
        }
    });

    fab.addEventListener('click', () => {
        currentlyEditingEntryId = null;
        populateComposerView(null, 'edit');
        composerView.classList.add('visible');
        history.pushState({ view: 'composer' }, '', '#new-entry');
    });

    document.body.addEventListener('click', (e) => {
        // Handle checklist item clicks directly in the timeline view for quick toggling.
        // We simply return to allow the default behavior (toggling checkbox) to happen,
        // but prevent the "open composer" logic below from running.
        if (e.target.closest('.journal-card .checklist-item')) {
            return;
        }

        if (e.target.closest('#show-graph-btn')) {
            showGraphView();
            return;
        }

        const card = e.target.closest('.journal-card');
        if (card) {
            // Do not open composer if a link was clicked. Use closest() to handle nested tags inside links.
            if (e.target.closest('a')) return;

            const entryId = card.dataset.id;
            // Prevent opening dummy emoji entries which don't have real entry values
            if (entryId && entryId.startsWith('emoji-')) return;

            const journalId = card.dataset.journalId || appData.currentJournalId;
            currentlyEditingEntryId = entryId;
            appData.currentJournalId = journalId;
            const journal = appData.journals.find(j => j.id === journalId);
            if (journal && journal.entries && journal.entries[entryId]) {
                const entry = journal.entries[entryId];
                populateComposerView({ id: entryId, ...entry }, 'view');
                composerView.classList.add('visible');
            }
            return;
        }

        const emotionCard = e.target.closest('.emotion-day-card');
        if (emotionCard) {
            const date = emotionCard.dataset.date;
            showEmojiPicker(date);
            return;
        }
    });

    // Handle checklist item changes (toggling) reliably via the change event.
    // This catches the native checkbox toggle and saves the new state.
    document.body.addEventListener('change', (e) => {
        if (e.target.matches('.journal-card .checklist-item input[type="checkbox"]')) {
            const checkbox = e.target;
            const card = checkbox.closest('.journal-card');
            if (!card) return;

            const entryId = card.dataset.id;
            const journalId = card.dataset.journalId;

            // Sync the attribute so it persists in the innerHTML
            if (checkbox.checked) {
                checkbox.setAttribute('checked', 'checked');
            } else {
                checkbox.removeAttribute('checked');
            }

            // Save to Firebase
            if (journalsRef && journalId && entryId) {
                 const bodyTextElement = card.querySelector('.body-text');
                 if (bodyTextElement) {
                     const updatedHtml = bodyTextElement.innerHTML;
                     journalsRef.child(journalId).child('entries').child(entryId).update({ text: updatedHtml });
                 }
            }
        }
    });

    document.getElementById('back-to-journals-btn').addEventListener('click', () => showJournalsListView(appData.currentFolderId));
    document.getElementById('back-to-parent-folder-btn').addEventListener('click', (e) => {
        const parentId = e.currentTarget.dataset.parentId === 'undefined' ? null : e.currentTarget.dataset.parentId;
        showJournalsListView(parentId);
    });
    document.getElementById('back-to-journals-from-insights-btn').addEventListener('click', () => showJournalsListView(null));
    document.getElementById('prev-month-btn').addEventListener('click', () => {
        calendarDate.setMonth(calendarDate.getMonth() - 1);
        renderCalendar(calendarDate);
    });
    document.getElementById('next-month-btn').addEventListener('click', () => {
        calendarDate.setMonth(calendarDate.getMonth() + 1);
        renderCalendar(calendarDate);
    });

    const searchInput = document.getElementById('search-input');
    searchInput.addEventListener('input', () => {
        const searchTerm = searchInput.value.toLowerCase();
        let allEntries = [];
        let showJournalName = false;

        if (appData.currentJournalId) {
            const journal = appData.journals.find(j => j.id === appData.currentJournalId);
            if (journal && journal.entries) {
                allEntries = Object.keys(journal.entries).map(key => ({ id: key, journalId: journal.id, ...journal.entries[key] }));
            }
        } else {
            showJournalName = true;
            appData.journals.forEach(journal => {
                if (journal.entries) {
                    const entriesArray = Object.keys(journal.entries).map(key => ({
                        id: key, journalId: journal.id, journalName: journal.name, ...journal.entries[key]
                    }));
                    allEntries = allEntries.concat(entriesArray);
                }
            });
        }
        const filteredEntries = searchTerm.trim() === '' ? allEntries : allEntries.filter(entry => (new DOMParser().parseFromString(entry.text, 'text/html').body.textContent || '').toLowerCase().includes(searchTerm));
        filteredEntries.sort((a, b) => new Date(b.date) - new Date(a.date));
        renderJournalFeed(filteredEntries, showJournalName);
    });

    document.getElementById('search-toggle-btn').addEventListener('click', () => {
        const container = document.querySelector('.search-bar-container');
        container.classList.toggle('visible');
        if (container.classList.contains('visible')) {
            searchInput.focus();
        } else if (searchInput.value !== '') {
            searchInput.value = '';
            searchInput.dispatchEvent(new Event('input'));
        }
    });

    const lockAppBtn = document.getElementById('lock-app-btn');
    const backupBtn = document.getElementById('backup-btn');
    const showAllEntriesBtn = document.getElementById('show-all-entries-btn');
    const editJournalsBtn = document.getElementById('journals-list-edit-btn');
    const doneJournalsBtn = document.getElementById('journals-list-done-btn');

    function showAllEntriesView(pushState = true) {
        if (pushState) {
            history.pushState({ view: 'all-entries' }, '', '#all-entries');
        }

        // Clear out any journal-specific buttons from the header
        const timelineHeader = document.querySelector('#timeline-view .timeline-top-bar');
        const existingGraphBtn = document.getElementById('show-graph-btn');
        if (existingGraphBtn) existingGraphBtn.remove();
        const existingSpacer = timelineHeader.querySelector('.spacer');
        if (existingSpacer) existingSpacer.remove();

        let allEntries = [];
        appData.journals.forEach(journal => {
            if (journal.entries) {
                const entriesArray = Object.keys(journal.entries).map(key => ({
                    id: key, journalId: journal.id, journalName: journal.name, ...journal.entries[key]
                }));
                allEntries = allEntries.concat(entriesArray);
            }
            if (journal.type === 'emotion' && journal.emojis) {
                const emojiEntries = Object.keys(journal.emojis).map(dateString => ({
                    id: `emoji-${dateString}-${journal.id}`,
                    journalId: journal.id,
                    journalName: journal.name,
                    date: new Date(dateString + "T12:00:00Z").toISOString(), // Set to midday to avoid timezone issues
                    text: journal.emojis[dateString]
                }));
                allEntries = allEntries.concat(emojiEntries);
            }
        });
        allEntries.sort((a, b) => new Date(b.date) - new Date(a.date));
        document.querySelector('.search-bar-container').classList.remove('visible');
        mainTitle.textContent = "Ask me what I learned from all those years...";
        renderJournalFeed(allEntries, true);
        hideAllViews();
        timelineView.style.display = 'block';
        appData.currentJournalId = null;
        feedScope = null;
        fab.style.display = 'none'; // Hide FAB in this aggregate view
    }

    showAllEntriesBtn.addEventListener('click', showAllEntriesView);

    backupBtn.addEventListener('click', () => {
        if (!appData.currentUser) {
            alert("Please log in to create a backup.");
            return;
        }
        showConfirmModal('יצירת גיבוי', 'האם אתה בטוח שברצונך ליצור גיבוי? פעולה זו תחליף את הגיבוי הקיים.', () => {
            const journalsDataRef = database.ref(`users/${appData.currentUser.uid}/journals`);
            journalsDataRef.once('value', (snapshot) => {
                const dataToBackup = snapshot.val();
                if (dataToBackup) {
                    const backupRef = database.ref(`users/${appData.currentUser.uid}/journals_backup`);
                    backupRef.once('value')
                        .then(old => old.exists() && database.ref(`users/${appData.currentUser.uid}/journals_backup_prev`).set(old.val()))
                        .then(() => backupRef.set(dataToBackup))
                        .then(() => {
                            showToast('הגיבוי נוצר בהצלחה!');
                        })
                        .catch((error) => {
                            console.error("Backup failed: ", error);
                            showToast('יצירת הגיבוי נכשלה.');
                        });
                } else {
                    showToast('אין מידע לגבות.');
                }
            });
        });
    });

    // Restore only adds what is missing: nothing existing is overwritten or deleted
    document.getElementById('restore-btn').addEventListener('click', async () => {
        const root = database.ref(`users/${appData.currentUser.uid}`);
        if (!navigator.onLine) return showToast('צריך חיבור לאינטרנט כדי לשחזר');
        try {
            const [now, last, prev] = (await Promise.all(['journals', 'journals_backup', 'journals_backup_prev']
                .map(k => root.child(k).once('value')))).map(s => s.val() || {});
            const updates = {};
            let journals = 0, entries = 0;
            const isObject = v => v && typeof v === 'object';
            const merge = (have, from, path) => Object.entries(from).forEach(([key, value]) => {
                const to = `${path}${key}`;
                if (have[key] === undefined) {
                    updates[to] = value;
                    have[key] = value;
                    if (!path) { journals++; entries += Object.keys(value.entries || {}).length; }
                    else if (path.endsWith('/entries/')) entries++;
                } else if (isObject(have[key]) && isObject(value)) merge(have[key], value, `${to}/`);
            });
            // work on a copy, latest backup first
            const have = JSON.parse(JSON.stringify(now));
            merge(have, last, '');
            merge(have, prev, '');
            // drop paths already covered by a parent path
            Object.keys(updates).forEach(p => {
                if (Object.keys(updates).some(q => p.startsWith(`${q}/`))) delete updates[p];
            });
            if (!Object.keys(updates).length) return showToast('אין מה לשחזר: הכל כבר קיים');
            showConfirmModal('שחזור מגיבוי', `יוחזרו ${journals} יומנים ו-${entries} רשומות שחסרים, כולל כאלה שמחקת בכוונה. שום דבר קיים לא ישתנה.`, () => {
                root.child('journals').update(updates)
                    .then(() => showToast('השחזור הושלם'))
                    .catch(() => showToast('השחזור נכשל, לא בוצע שינוי'));
            });
        } catch (e) {
            showToast('לא ניתן לקרוא את הגיבוי');
        }
    });

    lockAppBtn.addEventListener('click', () => {
        hideAllViews();
        composerView.classList.remove('visible');
        pinView.style.display = 'flex';
        document.getElementById('pin-input').value = '';
        document.getElementById('pin-input').focus();
    });

    // Export everything to a file the user keeps
    document.getElementById('export-btn').addEventListener('click', async () => {
        const name = `luna-${new Date().toISOString().slice(0, 10)}.json`;
        const file = new File([JSON.stringify(appData.journals, null, 2)], name, { type: 'application/json' });
        if (navigator.canShare && navigator.canShare({ files: [file] })) {
            try { await navigator.share({ files: [file] }); } catch (e) { /* cancelled */ }
            return;
        }
        const a = document.createElement('a');
        a.href = URL.createObjectURL(file);
        a.download = name;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    });

    editJournalsBtn.addEventListener('click', () => {
        journalsListView.classList.add('edit-mode');
        editJournalsBtn.style.display = 'none';
        doneJournalsBtn.style.display = 'block';
    });

    doneJournalsBtn.addEventListener('click', () => {
        journalsListView.classList.remove('edit-mode');
        doneJournalsBtn.style.display = 'none';
        editJournalsBtn.style.display = 'block';
    });

    const journalsListContainer = document.getElementById('journals-list-container');
    journalsListContainer.addEventListener('click', (e) => {
        if (!journalsRef) return;
        if (journalsListView.classList.contains('edit-mode')) {
            const deleteBtn = e.target.closest('.delete-journal-btn');
            if (deleteBtn) {
                const journalId = deleteBtn.dataset.id;
                const journal = appData.journals.find(j => j.id === journalId);
                if (journal) {
                    showConfirmModal('מחיקת יומן', `האם אתה בטוח שברצונך למחוק את "${journal.name}"? פעולה זו תמחק גם את כל התוכן שבפנים.`, () => {
                        deleteJournalAndChildren(journalId);
                    });
                }
                return; // Prevent fall-through to other click handlers in edit mode
            }

            const editBtn = e.target.closest('.edit-journal-btn');
            if (editBtn) {
                const journalId = editBtn.dataset.id;
                openEditJournalModal(journalId);
                return; // Prevent fall-through
            }

        } else {
            const journalItem = e.target.closest('.journal-list-item');
            if (journalItem) {
                const journalId = journalItem.dataset.id;
                const journal = appData.journals.find(j => j.id === journalId);
                if (journal && journal.type === 'folder') {
                    showJournalsListView(journalId); // Navigate into the folder
                } else {
                    showTimelineView(journalId); // Open the journal timeline
                }
            }
        }
    });

    function deleteJournalAndChildren(journalId) {
        if (!journalsRef) return;

        const journalToDelete = appData.journals.find(j => j.id === journalId);
        if (!journalToDelete) return;

        // Find and delete all children recursively
        if (journalToDelete.type === 'folder') {
            const children = appData.journals.filter(j => j.parentId === journalId);
            children.forEach(child => {
                // This recursive call will handle nested folders
                deleteJournalAndChildren(child.id);
            });
        }

        // After all children are handled, delete the journal itself
        journalsRef.child(journalId).remove();
    }

    const newJournalModal = document.getElementById('new-journal-modal');
    const newJournalNameInput = document.getElementById('new-journal-name-input');
    const createNewJournalBtn = document.getElementById('create-new-journal-btn');
    const cancelNewJournalBtn = document.getElementById('cancel-new-journal-btn');

    function openNewJournalModal() {
        newJournalNameInput.value = '';
        document.getElementById('new-journal-type-select').value = 'default';
        document.getElementById('template-editor-container').style.display = 'none';
        document.getElementById('new-journal-template-input').value = '';
        // Reset icon picker selection
        document.querySelectorAll('#new-journal-icon-picker .icon-picker-btn.selected').forEach(btn => {
            btn.classList.remove('selected');
        });
        newJournalModal.style.display = 'flex';
        newJournalNameInput.focus();
    }

    document.getElementById('add-journal-fab').addEventListener('click', openNewJournalModal);
    document.getElementById('create-first-journal-btn').addEventListener('click', openNewJournalModal);

    // Handle icon selection in the new journal modal
    document.getElementById('new-journal-icon-picker').addEventListener('click', (e) => {
        const clickedBtn = e.target.closest('.icon-picker-btn');
        if (!clickedBtn) return;

        // Allow unselecting by clicking the same icon again
        if (clickedBtn.classList.contains('selected')) {
            clickedBtn.classList.remove('selected');
        } else {
            // Remove 'selected' from any other button
            document.querySelectorAll('#new-journal-icon-picker .icon-picker-btn.selected').forEach(btn => {
                btn.classList.remove('selected');
            });
            // Add 'selected' to the clicked button
            clickedBtn.classList.add('selected');
        }
    });

    document.getElementById('new-journal-type-select').addEventListener('change', (e) => {
        const templateEditor = document.getElementById('template-editor-container');
        if (e.target.value === 'template' || e.target.value === 'questions') {
            templateEditor.style.display = 'block';
        } else {
            templateEditor.style.display = 'none';
        }
    });

    function closeNewJournalModal() {
        newJournalModal.style.display = 'none';
    }

    cancelNewJournalBtn.addEventListener('click', closeNewJournalModal);

    createNewJournalBtn.addEventListener('click', () => {
        if (!journalsRef) return;
        const newName = newJournalNameInput.value.trim();
        const selectedType = document.getElementById('new-journal-type-select').value;
        const selectedIconEl = document.querySelector('#new-journal-icon-picker .icon-picker-btn.selected');
        let icon = selectedIconEl ? selectedIconEl.dataset.icon : null;

        let type = selectedType;
        let subtype = '';
        let template = '';

        if (selectedType.startsWith('emotion_')) {
            type = 'emotion';
            subtype = selectedType;
    } else if (type === 'template' || type === 'questions') {
            template = document.getElementById('new-journal-template-input').value;
        } else if (type === 'folder' && !icon) {
            icon = 'folder'; // Default icon for folders
        }

        if (newName) {
            const journalData = {
                name: newName,
                type: type,
                parentId: appData.currentFolderId || null,
            };

            if (icon) {
                journalData.icon = icon;
            }

            // Only add properties specific to non-folder types
            if (type !== 'folder') {
                journalData.subtype = subtype;
                journalData.template = template;
                journalData.entries = {};
            }

            const newJournalRef = journalsRef.push();
            const newJournal = { ...journalData, id: newJournalRef.key };

            newJournalRef.set(journalData).then(() => {
                showToast(`"${newName}" נוצר בהצלחה`);
            });

            closeNewJournalModal();
        }
    });

    // --- Edit Journal Modal Logic ---
    const editJournalModal = document.getElementById('edit-journal-modal');
    const editJournalNameInput = document.getElementById('edit-journal-name-input');
    const cancelEditJournalBtn = document.getElementById('cancel-edit-journal-btn');
    const saveEditJournalBtn = document.getElementById('save-edit-journal-btn');
    let currentlyEditingJournalId = null;

    function openEditJournalModal(journalId) {
        currentlyEditingJournalId = journalId;
        const journal = appData.journals.find(j => j.id === journalId);
        if (!journal) return;

        editJournalNameInput.value = journal.name;

        const newJournalPicker = document.getElementById('new-journal-icon-picker');
        const editJournalPicker = document.getElementById('edit-journal-icon-picker');

        // --- DYNAMICALLY POPULATE ICONS ---
        // Clear previous icons
        editJournalPicker.innerHTML = '';

        // Clone icons from the new journal modal
        const icons = newJournalPicker.querySelectorAll('.icon-picker-btn');
        icons.forEach(iconBtn => {
            const clone = iconBtn.cloneNode(true);
            clone.classList.remove('selected'); // Ensure no selection is carried over
            if (clone.dataset.icon === journal.icon) {
                clone.classList.add('selected');
            }
            editJournalPicker.appendChild(clone);
        });

        // Add the "remove icon" button specifically for the edit modal
        const removeIconButton = document.createElement('button');
        removeIconButton.className = 'icon-picker-btn';
        removeIconButton.dataset.icon = '';
        removeIconButton.innerHTML = '<i data-lucide="x-circle"></i>';
        if (!journal.icon) { // Select if the journal has no icon
             removeIconButton.classList.add('selected');
        }
        editJournalPicker.appendChild(removeIconButton);


        editJournalModal.style.display = 'flex';
        lucide.createIcons(); // Render the newly added icons
    }

    function closeEditJournalModal() {
        editJournalModal.style.display = 'none';
        currentlyEditingJournalId = null;
    }

    cancelEditJournalBtn.addEventListener('click', closeEditJournalModal);

    saveEditJournalBtn.addEventListener('click', () => {
        if (!currentlyEditingJournalId || !journalsRef) return;

        const newName = editJournalNameInput.value.trim();
        if (!newName) {
            alert('Journal name cannot be empty.');
            return;
        }

        const selectedIconEl = document.querySelector('#edit-journal-icon-picker .icon-picker-btn.selected');
        const icon = selectedIconEl ? selectedIconEl.dataset.icon : null;

        const updates = {
            name: newName,
            icon: icon
        };

        journalsRef.child(currentlyEditingJournalId).update(updates).then(() => {
            showToast('Journal updated successfully');
            closeEditJournalModal();
        });
    });

    // Handle icon selection in the edit journal modal
    document.getElementById('edit-journal-icon-picker').addEventListener('click', (e) => {
        const clickedBtn = e.target.closest('.icon-picker-btn');
        if (!clickedBtn) return;

        if (clickedBtn.classList.contains('selected')) {
            clickedBtn.classList.remove('selected');
        } else {
            document.querySelectorAll('#edit-journal-icon-picker .icon-picker-btn.selected').forEach(btn => {
                btn.classList.remove('selected');
            });
            clickedBtn.classList.add('selected');
        }
    });


    const insightsStatsContainer = document.querySelector('.insights-main-stats');
    insightsStatsContainer.addEventListener('click', (e) => {
        const card = e.target.closest('.stat-card.expandable');
        if (!card) return;

        const yearTab = e.target.closest('.year-selector-tab');
        if (yearTab) {
            const year = yearTab.dataset.year;
            if (year === 'all-time') {
                insightsChart.allTime = true;
            } else {
                insightsChart.allTime = false;
                insightsChart.selectedYear = parseInt(year);
            }
            const stats = calculateInsights();
            renderInsightsDetailView(stats);
            return;
        }

        const isExpanded = card.classList.contains('expanded');

        insightsStatsContainer.classList.remove('journaled-expanded', 'written-expanded');
        insightsStatsContainer.querySelectorAll('.stat-card.expandable').forEach(c => c.classList.remove('expanded'));

        if (!isExpanded) {
            card.classList.add('expanded');
            const statType = card.dataset.stat;
            if (statType === 'journaled' || statType === 'written') {
                insightsStatsContainer.classList.add(`${statType}-expanded`);
            }
        }
    });

    // --- Authentication & PIN Logic ---
    const showLoginBtn = document.getElementById('show-login-btn');
    const showSignupBtn = document.getElementById('show-signup-btn');
    const loginForm = document.getElementById('login-form');
    const signupForm = document.getElementById('signup-form');
    const loginBtn = document.getElementById('login-btn');
    const signupBtn = document.getElementById('signup-btn');
    const forgotPasswordLink = document.getElementById('forgot-password-link');
    const logoutBtn = document.getElementById('logout-btn');
    const pinSetupBtn = document.getElementById('pin-setup-btn');
    const pinSubmitBtn = document.getElementById('pin-submit-btn');

    // --- Enter Key Listeners for Auth Forms ---
    document.querySelectorAll('#login-form input').forEach(input => {
        input.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') loginBtn.click();
        });
    });

    document.querySelectorAll('#signup-form input').forEach(input => {
        input.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') signupBtn.click();
        });
    });

    const nameKey = (name) => encodeURIComponent(name).replace(/\./g, '%2E');

    // --- PIN Pad Logic ---
    function setupPinPad(viewId, inputId, submitBtnId) {
        const view = document.getElementById(viewId);
        const input = document.getElementById(inputId);
        const submitBtn = document.getElementById(submitBtnId);
        const dots = view.querySelectorAll('.pin-dot');
        const keys = view.querySelectorAll('.pin-key');

        function updateDots() {
            const val = input.value;
            dots.forEach((dot, index) => {
                if (index < val.length) {
                    dot.classList.add('filled');
                } else {
                    dot.classList.remove('filled');
                }
            });
        }

        keys.forEach(key => {
            // Mobile Touch Support for Visual Feedback
            key.addEventListener('touchstart', (e) => {
                e.preventDefault(); // Prevent ghost clicks
                key.classList.add('active');
                if (navigator.vibrate) navigator.vibrate(15);
                key.click(); // Manually trigger click
            });

            const removeActive = () => key.classList.remove('active');
            key.addEventListener('touchend', removeActive);
            key.addEventListener('touchcancel', removeActive);

            key.addEventListener('click', (e) => {
                // e.preventDefault() is handled in touchstart if touched,
                // but we need it here for mouse clicks
                if (e.cancelable) e.preventDefault();

                // Haptic feedback (for mouse clicks on supported devices)
                // Debounce slightly if triggered by touchstart to avoid double vibrate
                if (!e.isTrusted && navigator.vibrate) {
                    // Triggered by script (touch), vibration already happened
                } else if (navigator.vibrate) {
                    navigator.vibrate(15);
                }

                const keyVal = key.dataset.key;
                if (keyVal === 'backspace') {
                    input.value = input.value.slice(0, -1);
                } else if (input.value.length < 4) {
                    input.value += keyVal;
                }
                updateDots();

                // Auto-submit if 4 digits
                if (input.value.length === 4) {
                    // Small delay for visual feedback
                    setTimeout(() => {
                        submitBtn.click();
                    }, 100);
                }
            });
        });

        // Also sync if user types on keyboard (if input keeps focus, though hidden)
        input.addEventListener('input', updateDots);

        // Clear on view show
        const originalDisplay = view.style.display;
        const observer = new MutationObserver((mutations) => {
            mutations.forEach((mutation) => {
                if (mutation.type === 'attributes' && mutation.attributeName === 'style') {
                    if (view.style.display !== 'none') {
                        input.value = '';
                        updateDots();
                        input.focus();
                    }
                }
            });
        });
        observer.observe(view, { attributes: true });
    }

    setupPinPad('pin-setup-view', 'pin-setup-input', 'pin-setup-btn');
    setupPinPad('pin-view', 'pin-input', 'pin-submit-btn');

    document.getElementById('pin-setup-input').addEventListener('keydown', (e) => {
        if (e.key === 'Enter') pinSetupBtn.click();
    });


    showLoginBtn.addEventListener('click', () => {
        loginForm.style.display = 'flex';
        signupForm.style.display = 'none';
        showLoginBtn.classList.add('active');
        showSignupBtn.classList.remove('active');
    });

    showSignupBtn.addEventListener('click', () => {
        loginForm.style.display = 'none';
        signupForm.style.display = 'flex';
        showLoginBtn.classList.remove('active');
        showSignupBtn.classList.add('active');
    });

    signupBtn.addEventListener('click', () => {
        try {
            const username = document.getElementById('signup-username').value.trim();
            const email = document.getElementById('signup-email').value.trim();
            const password = document.getElementById('signup-password').value;

            if (!username || !email || !password) {
                alert("Please fill all fields.");
                return;
            }

            auth.createUserWithEmailAndPassword(email, password)
                .then((userCredential) => {
                    const user = userCredential.user;
                    // Also return the promise from the set operation
                    return database.ref(`users/${user.uid}/profile`).set({
                        username: username,
                        email: email
                    });
                })
                .catch((error) => {
                    console.error("Firebase auth error:", error);
                    alert(error.message)
                });
        } catch (error) {
            alert(`An unexpected error occurred: ${error.message}`);
        }
    });

    loginBtn.addEventListener('click', () => {
        try {
            const emailOrUsername = document.getElementById('login-email-username').value.trim();
            const password = document.getElementById('login-password').value;

            if (!emailOrUsername || !password) {
                alert("Please fill all fields.");
                return;
            }

            if (emailOrUsername.includes('@')) {
                auth.signInWithEmailAndPassword(emailOrUsername, password)
                    .catch((error) => alert(error.message));
            } else {
                database.ref(`usernames/${nameKey(emailOrUsername)}`).once('value')
                    .then((snap) => snap.exists()
                        ? auth.signInWithEmailAndPassword(snap.val().email, password)
                        : alert('שם המשתמש לא נמצא. יש להתחבר פעם אחת עם אימייל.'))
                    .catch((error) => alert(error.message));
            }
        } catch (error) {
            alert(`An unexpected error occurred: ${error.message}`);
        }
    });

    forgotPasswordLink.addEventListener('click', (e) => {
        e.preventDefault();
        try {
            const email = prompt("Please enter your email address to reset your password:");
            if (email) {
                auth.sendPasswordResetEmail(email)
                    .then(() => alert("Password reset email sent!"))
                    .catch((error) => alert(error.message));
            }
        } catch (error) {
            alert(`An unexpected error occurred: ${error.message}`);
        }
    });

    logoutBtn.addEventListener('click', () => {
        auth.signOut();
    });

    pinSetupBtn.addEventListener('click', async () => {
        const pinInput = document.getElementById('pin-setup-input');
        const pin = pinInput.value;
        if (pin.length === 4 && /^\d{4}$/.test(pin)) {
            showLoadingIndicator();
            const pinHash = await hashPin(pin);
            localStorage.setItem(`luna_pin_${appData.currentUser.uid}`, pinHash);
            initializeData(appData.currentUser);
        } else {
            alert("Please enter a 4-digit PIN.");
            pinInput.value = '';
        }
    });

    const verifyPin = async () => {
        const pinInput = document.getElementById('pin-input');
        const pin = pinInput.value;
        if (pin.length === 4) {
            const storedHash = localStorage.getItem(`luna_pin_${appData.currentUser.uid}`);
            const enteredHash = await hashPin(pin);
            if (enteredHash === storedHash) {
                showLoadingIndicator();
                initializeData(appData.currentUser);
            } else {
                const pinBox = pinView.querySelector('.password-container');
                pinBox.classList.add('shake');
                if (navigator.vibrate) navigator.vibrate([30, 50, 30]);
                setTimeout(() => {
                    pinBox.classList.remove('shake');
                    pinInput.value = '';
                    pinInput.dispatchEvent(new Event('input'));
                }, 450);
            }
        }
    };

    pinSubmitBtn.addEventListener('click', verifyPin);

    const faceBtn = document.getElementById('face-btn');
    const faceToggle = document.getElementById('face-toggle-btn');
    const faceKey = () => `luna_faceid_${appData.currentUser?.uid}`;
    const random = () => crypto.getRandomValues(new Uint8Array(32));
    const paintFace = () => {
        const on = !!localStorage.getItem(faceKey());
        faceBtn.hidden = !on;
        faceToggle.setAttribute('aria-label', on ? 'ביטול Face ID' : 'הפעלת Face ID');
    };
    new MutationObserver(paintFace).observe(pinView, { attributes: true, attributeFilter: ['style'] });
    new MutationObserver(paintFace).observe(journalsListView, { attributes: true, attributeFilter: ['style'] });

    faceToggle.addEventListener('click', async () => {
        if (localStorage.getItem(faceKey())) {
            localStorage.removeItem(faceKey());
            showToast('Face ID בוטל');
            return paintFace();
        }
        try {
            const user = appData.currentUser;
            const credential = await navigator.credentials.create({ publicKey: {
                challenge: random(),
                rp: { name: 'Luna' },
                user: { id: new TextEncoder().encode(user.uid), name: user.email, displayName: 'Luna' },
                pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
                authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required' }
            } });
            localStorage.setItem(faceKey(), btoa(String.fromCharCode(...new Uint8Array(credential.rawId))));
            showToast('Face ID הופעל');
            paintFace();
        } catch (e) {
            showToast('לא ניתן להפעיל Face ID');
        }
    });

    faceBtn.addEventListener('click', async () => {
        try {
            const id = Uint8Array.from(atob(localStorage.getItem(faceKey())), c => c.charCodeAt(0));
            await navigator.credentials.get({ publicKey: { challenge: random(), allowCredentials: [{ type: 'public-key', id }], userVerification: 'required' } });
            showLoadingIndicator();
            initializeData(appData.currentUser);
        } catch (e) { /* cancelled: the PIN pad is still there */ }
    });
    document.getElementById('pin-input').addEventListener('keydown', (e) => {
        if (e.key === 'Enter') verifyPin();
    });

    function migrateJournalTypes() {
        if (!journalsRef) return;

        appData.journals.forEach(journal => {
            let updatePayload = {};
            let needsUpdate = false;

            switch (journal.name) {
                case 'משקל':
                    if (journal.type !== 'graph') {
                        updatePayload.type = 'graph';
                        needsUpdate = true;
                    }
                    break;
                case 'רגשות':
                    if (journal.type !== 'emotion' || journal.subtype !== 'emotion_default') {
                        updatePayload.type = 'emotion';
                        updatePayload.subtype = 'emotion_default';
                        needsUpdate = true;
                    }
                    break;
                case 'בריכה':
                    if (journal.type !== 'emotion' || journal.subtype !== 'emotion_pool') {
                        updatePayload.type = 'emotion';
                        updatePayload.subtype = 'emotion_pool';
                        needsUpdate = true;
                    }
                    break;
                case 'ויטמינים':
                    const originalTemplate = "ויטמין D\nויטמין B12";
                    if (journal.type !== 'template' || journal.template !== originalTemplate) {
                        updatePayload.type = 'template';
                        updatePayload.template = originalTemplate;
                        needsUpdate = true;
                    }
                    break;
                default:
                    // For any other journal, if it doesn't have a type, set it to default.
                    if (typeof journal.type === 'undefined' || journal.type === '') {
                        updatePayload.type = 'default';
                        updatePayload.subtype = '';
                        updatePayload.template = '';
                        needsUpdate = true;
                    }
                    break;
            }

            if (needsUpdate) {
                journalsRef.child(journal.id).update(updatePayload);
            }
        });
    }

    // --- Main App Logic ---
    function initializeData(user) {
        appData.currentUser = user;
        journalsRef = database.ref(`users/${user.uid}/journals`);

        hideAllViews();

        // register the username so it can be used to sign in next time
        database.ref(`users/${user.uid}/profile/username`).once('value').then((snap) => {
            if (snap.exists()) return database.ref(`usernames/${nameKey(snap.val())}`).set({ uid: user.uid, email: user.email });
        }).catch(() => { /* name taken by another account */ });

        let isFirstLoad = true;
        journalsRef.off();
        journalsRef.on('value', (snapshot) => {
            const journalsData = snapshot.val();
            appData.journals = journalsData ? Object.keys(journalsData).map(key => ({ id: key, ...journalsData[key] })) : [];

            if (isFirstLoad) {
                hideLoadingIndicator();
                migrateJournalTypes();
                migrateJournalParentIds();
            }

            const stats = calculateInsights();
            renderInsightsWidget(stats);

            const isInsightsVisible = insightsView.style.display === 'block';
            const isTimelineVisible = timelineView.style.display === 'block';

            if (isInsightsVisible) {
                renderInsightsDetailView(stats);
                renderCalendar(calendarDate);
            } else if (isTimelineVisible) {
                if (feedScope) {
                    const currentJournalExists = appData.journals.some(j => j.id === feedScope);
                    if (currentJournalExists) {
                        showTimelineView(feedScope, false);
                    } else {
                        showJournalsListView(null, false);
                    }
                } else {
                    showAllEntriesView(false);
                }
            } else {
                // Initial load: Replace state instead of pushing to avoid "Back" doing nothing
                showJournalsListView(appData.currentFolderId || null, false);
                const folderId = appData.currentFolderId || null;
                const urlHash = folderId ? `#folder-${folderId}` : '#home';
                history.replaceState({ view: 'list', folderId: folderId }, '', urlHash);
            }
            isFirstLoad = false;
        }, (error) => {
            console.error("Firebase read failed: " + error.code);
            alert("Could not read data. Check security rules and network connection.");
        });
    }

    // --- Auth State Change Listener ---
    // Start splash screen timer
    const splashMinTime = new Promise(resolve => setTimeout(resolve, 700));
    auth.onAuthStateChanged(async user => {
        hideLoadingIndicator(); // This hides the moon loader, but we now have the full splash overlay

        // Wait for minimum splash time
        await splashMinTime;

        const splashOverlay = document.getElementById('splash-screen-overlay');
        if (splashOverlay) {
            splashOverlay.classList.add('fade-out');
            setTimeout(() => splashOverlay.remove(), 300); // Remove from DOM after fade
        }

        if (user) {
            appData.currentUser = user;

            // Set Greeting
            const greetingEl = document.getElementById('pin-greeting');
            if (greetingEl) {
                let userName = user.displayName;
                if (userName) {
                    greetingEl.textContent = `שלום ${userName}`;
                } else {
                    // Try fetching from DB if displayName is empty
                    database.ref(`users/${user.uid}/profile/username`).once('value').then(snap => {
                        if (snap.exists()) {
                             greetingEl.textContent = `שלום ${snap.val()}`;
                        } else {
                             greetingEl.textContent = "ברוכים השבים";
                        }
                    });
                }
            }

            const pinHash = localStorage.getItem(`luna_pin_${user.uid}`);
            hideAllViews();
            if (pinHash) {
                pinView.style.display = 'flex';
                document.getElementById('pin-input').focus();
            } else {
                pinSetupView.style.display = 'flex';
                document.getElementById('pin-setup-input').focus();
            }
        } else {
            appData.currentUser = null;
            if (journalsRef) {
                journalsRef.off();
            }
            hideAllViews();
            authView.style.display = 'flex';
        }
    });

    // --- Graph View Event Listeners ---
    document.getElementById('back-to-timeline-from-graph-btn').addEventListener('click', () => history.back());

    document.querySelector('.graph-filters').addEventListener('click', (e) => {
        if (e.target.classList.contains('filter-btn')) {
            document.querySelectorAll('.graph-filters .filter-btn').forEach(btn => {
                btn.classList.remove('active');
            });
            e.target.classList.add('active');

            const range = e.target.dataset.range;
            const journal = appData.journals.find(j => j.id === appData.currentJournalId);
            const data = parseWeightData(journal);
            renderWeightChart(data, range);
        }
    });
    // Expose for testing
    window.showJournalsListView = showJournalsListView;
    window.showTimelineView = showTimelineView;
    window.appData = appData;
    window.openNewJournalModal = openNewJournalModal;
    window.lunaKeep = (text) => {
        const journal = appData.journals.find(j => j.name === 'מחשבות') || appData.journals.find(j => !j.type || j.type === 'default');
        if (!journal) return showToast('אין יומן רגיל לשמירה');
        const box = document.createElement('div');
        text.split('\n').forEach(line => { const d = box.appendChild(document.createElement('div')); d.textContent = line; if (!line) d.innerHTML = '<br>'; });
        journalsRef.child(journal.id).child('entries').push({ date: new Date().toISOString(), text: box.innerHTML })
            .then(() => showToast(`נשמר ב${journal.name}`));
    };
});
