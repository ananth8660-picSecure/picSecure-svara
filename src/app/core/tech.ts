/**
 * Software and technology questions ("Angular ante enti", "what is Docker", "learn Python"). A word like "Angular",
 * "Python" or "React" also means other things, so each technology is tied to its exact encyclopedia article (never
 * "angular momentum" for Angular) and to the places people learn it. Network-free.
 */
export interface Tech { name: string; title: string; learn: { label: string; url: string }[] }

const W3 = (path: string) => ({ label: 'W3Schools', url: `https://www.w3schools.com/${path}` });
const MDN = (path: string) => ({ label: 'MDN', url: `https://developer.mozilla.org/en-US/docs/${path}` });
const DOCS = (url: string) => ({ label: 'Official guide', url });

/** name, article title, learning links; keys are the ways people say it. */
const LIST: [string[], string, string, Tech['learn']][] = [
  [['angular', 'angular framework', 'angular 2', 'angular web framework'], 'Angular', 'Angular (web framework)', [DOCS('https://angular.dev/tutorials'), W3('typescript/')]],
  [['angularjs', 'angular js'], 'AngularJS', 'AngularJS', [W3('angular/')]],
  [['react', 'reactjs', 'react js', 'react.js'], 'React', 'React (software)', [DOCS('https://react.dev/learn'), W3('react/')]],
  [['react native'], 'React Native', 'React Native', [DOCS('https://reactnative.dev/docs/getting-started')]],
  [['vue', 'vuejs', 'vue js', 'vue.js'], 'Vue.js', 'Vue.js', [DOCS('https://vuejs.org/guide/introduction.html'), W3('vue/')]],
  [['next js', 'nextjs', 'next.js'], 'Next.js', 'Next.js', [DOCS('https://nextjs.org/learn')]],
  [['node', 'nodejs', 'node js', 'node.js'], 'Node.js', 'Node.js', [DOCS('https://nodejs.org/en/learn'), W3('nodejs/')]],
  [['express', 'expressjs', 'express js', 'express.js'], 'Express.js', 'Express.js', [DOCS('https://expressjs.com/en/starter/installing.html')]],
  [['javascript', 'java script', 'js'], 'JavaScript', 'JavaScript', [MDN('Web/JavaScript/Guide'), W3('js/')]],
  [['typescript', 'type script', 'ts'], 'TypeScript', 'TypeScript', [DOCS('https://www.typescriptlang.org/docs/'), W3('typescript/')]],
  [['html', 'html5'], 'HTML', 'HTML', [MDN('Learn_web_development/Core/Structuring_content'), W3('html/')]],
  [['css', 'css3'], 'CSS', 'CSS', [MDN('Learn_web_development/Core/Styling_basics'), W3('css/')]],
  [['sass', 'scss'], 'Sass', 'Sass (style sheet language)', [DOCS('https://sass-lang.com/guide/'), W3('sass/')]],
  [['bootstrap'], 'Bootstrap', 'Bootstrap (front-end framework)', [DOCS('https://getbootstrap.com/docs/5.3/getting-started/introduction/'), W3('bootstrap5/')]],
  [['tailwind', 'tailwind css', 'tailwindcss'], 'Tailwind CSS', 'Tailwind CSS', [DOCS('https://tailwindcss.com/docs')]],
  [['jquery'], 'jQuery', 'jQuery', [W3('jquery/')]],
  [['python', 'python language', 'python programming'], 'Python', 'Python (programming language)', [DOCS('https://docs.python.org/3/tutorial/'), W3('python/')]],
  [['java', 'java language', 'java programming', 'core java'], 'Java', 'Java (programming language)', [DOCS('https://dev.java/learn/'), W3('java/')]],
  [['c language', 'c programming', 'c programming language'], 'C', 'C (programming language)', [W3('c/')]],
  [['c++', 'cpp', 'c plus plus'], 'C++', 'C++', [W3('cpp/')]],
  [['c#', 'c sharp', 'csharp'], 'C#', 'C Sharp (programming language)', [DOCS('https://learn.microsoft.com/dotnet/csharp/'), W3('cs/')]],
  [['.net', 'dotnet', 'dot net', 'asp.net'], '.NET', '.NET', [DOCS('https://learn.microsoft.com/dotnet/')]],
  [['go language', 'golang', 'go programming', 'go lang'], 'Go', 'Go (programming language)', [DOCS('https://go.dev/learn/'), W3('go/')]],
  [['rust language', 'rust programming', 'rust lang'], 'Rust', 'Rust (programming language)', [DOCS('https://www.rust-lang.org/learn'), W3('rust/')]],
  [['kotlin'], 'Kotlin', 'Kotlin (programming language)', [DOCS('https://kotlinlang.org/docs/getting-started.html'), W3('kotlin/')]],
  [['swift language', 'swift programming', 'swiftui'], 'Swift', 'Swift (programming language)', [DOCS('https://www.swift.org/getting-started/')]],
  [['dart', 'dart language'], 'Dart', 'Dart (programming language)', [DOCS('https://dart.dev/language')]],
  [['flutter'], 'Flutter', 'Flutter (software)', [DOCS('https://docs.flutter.dev/get-started')]],
  [['php'], 'PHP', 'PHP', [DOCS('https://www.php.net/manual/en/tutorial.php'), W3('php/')]],
  [['ruby language', 'ruby programming', 'ruby on rails', 'rails'], 'Ruby', 'Ruby (programming language)', [DOCS('https://www.ruby-lang.org/en/documentation/')]],
  [['r language', 'r programming'], 'R', 'R (programming language)', [W3('r/')]],
  [['sql'], 'SQL', 'SQL', [W3('sql/')]],
  [['mysql', 'my sql'], 'MySQL', 'MySQL', [DOCS('https://dev.mysql.com/doc/refman/8.4/en/tutorial.html'), W3('mysql/')]],
  [['postgresql', 'postgres', 'postgre sql'], 'PostgreSQL', 'PostgreSQL', [DOCS('https://www.postgresql.org/docs/current/tutorial.html'), W3('postgresql/')]],
  [['mongodb', 'mongo db', 'mongo'], 'MongoDB', 'MongoDB', [DOCS('https://www.mongodb.com/docs/manual/tutorial/getting-started/'), W3('mongodb/')]],
  [['redis'], 'Redis', 'Redis', [DOCS('https://redis.io/docs/latest/get-started/')]],
  [['firebase'], 'Firebase', 'Firebase', [DOCS('https://firebase.google.com/docs')]],
  [['git'], 'Git', 'Git', [DOCS('https://git-scm.com/book/en/v2'), W3('git/')]],
  [['github', 'git hub'], 'GitHub', 'GitHub', [DOCS('https://docs.github.com/en/get-started')]],
  [['docker'], 'Docker', 'Docker (software)', [DOCS('https://docs.docker.com/get-started/')]],
  [['kubernetes', 'k8s'], 'Kubernetes', 'Kubernetes', [DOCS('https://kubernetes.io/docs/tutorials/')]],
  [['linux'], 'Linux', 'Linux', [DOCS('https://linuxjourney.com/')]],
  [['jenkins'], 'Jenkins', 'Jenkins (software)', [DOCS('https://www.jenkins.io/doc/tutorials/')]],
  [['devops', 'dev ops'], 'DevOps', 'DevOps', []],
  [['aws', 'amazon web services'], 'AWS', 'Amazon Web Services', [DOCS('https://aws.amazon.com/getting-started/'), W3('aws/')]],
  [['azure', 'microsoft azure'], 'Microsoft Azure', 'Microsoft Azure', [DOCS('https://learn.microsoft.com/training/azure/')]],
  [['google cloud', 'gcp'], 'Google Cloud', 'Google Cloud Platform', [DOCS('https://cloud.google.com/docs/get-started')]],
  [['cloud computing', 'cloud'], 'Cloud computing', 'Cloud computing', []],
  [['api', 'apis'], 'API', 'API', [MDN('Learn_web_development/Extensions/Client-side_APIs/Introduction')]],
  [['rest api', 'rest', 'restful api', 'restful'], 'REST', 'REST', []],
  [['graphql', 'graph ql'], 'GraphQL', 'GraphQL', [DOCS('https://graphql.org/learn/')]],
  [['json'], 'JSON', 'JSON', [W3('js/js_json_intro.asp')]],
  [['xml'], 'XML', 'XML', [W3('xml/')]],
  [['http', 'https'], 'HTTP', 'HTTP', [MDN('Web/HTTP')]],
  [['dns'], 'DNS', 'Domain Name System', []],
  [['webrtc', 'web rtc'], 'WebRTC', 'WebRTC', [MDN('Web/API/WebRTC_API')]],
  [['oops', 'oop', 'object oriented programming'], 'Object-oriented programming', 'Object-oriented programming', []],
  [['data structures', 'data structure', 'dsa'], 'Data structures', 'Data structure', [W3('dsa/')]],
  [['algorithm', 'algorithms'], 'Algorithms', 'Algorithm', [W3('dsa/')]],
  [['dbms', 'database', 'databases'], 'Databases', 'Database', [W3('sql/')]],
  [['machine learning', 'ml'], 'Machine learning', 'Machine learning', [W3('python/python_ml_getting_started.asp')]],
  [['artificial intelligence', 'ai'], 'Artificial intelligence', 'Artificial intelligence', [W3('ai/')]],
  [['deep learning'], 'Deep learning', 'Deep learning', []],
  [['data science'], 'Data science', 'Data science', [W3('datascience/')]],
  [['cyber security', 'cybersecurity', 'computer security'], 'Cyber security', 'Computer security', [W3('cybersecurity/')]],
  [['blockchain', 'block chain'], 'Blockchain', 'Blockchain', []],
  [['android', 'android development'], 'Android', 'Android (operating system)', [DOCS('https://developer.android.com/courses')]],
  [['ios', 'ios development'], 'iOS', 'iOS', [DOCS('https://developer.apple.com/tutorials/app-dev-training')]],
  [['capacitor', 'capacitor js', 'capacitorjs'], 'Capacitor', 'Ionic (mobile app framework)', [DOCS('https://capacitorjs.com/docs')]],
  [['ionic', 'ionic framework'], 'Ionic', 'Ionic (mobile app framework)', [DOCS('https://ionicframework.com/docs')]],
  [['spring', 'spring boot', 'spring framework', 'springboot'], 'Spring Boot', 'Spring Framework', [DOCS('https://spring.io/guides')]],
  [['django'], 'Django', 'Django (web framework)', [DOCS('https://docs.djangoproject.com/en/stable/intro/'), W3('django/')]],
  [['flask', 'flask python'], 'Flask', 'Flask (web framework)', [DOCS('https://flask.palletsprojects.com/en/stable/quickstart/')]],
  [['pandas'], 'pandas', 'Pandas (software)', [W3('python/pandas/default.asp')]],
  [['numpy'], 'NumPy', 'NumPy', [W3('python/numpy/default.asp')]],
  [['tensorflow', 'tensor flow'], 'TensorFlow', 'TensorFlow', [DOCS('https://www.tensorflow.org/tutorials')]],
  [['pytorch', 'py torch'], 'PyTorch', 'PyTorch', [DOCS('https://pytorch.org/tutorials/')]],
  [['excel', 'ms excel', 'microsoft excel'], 'Microsoft Excel', 'Microsoft Excel', [W3('excel/')]],
  [['power bi', 'powerbi'], 'Power BI', 'Microsoft Power BI', [DOCS('https://learn.microsoft.com/training/powerplatform/power-bi')]],
  [['selenium'], 'Selenium', 'Selenium (software)', [DOCS('https://www.selenium.dev/documentation/')]],
  [['rxjs'], 'RxJS', 'ReactiveX', [DOCS('https://rxjs.dev/guide/overview')]],
  [['npm'], 'npm', 'npm', [DOCS('https://docs.npmjs.com/')]],
  [['webpack'], 'webpack', 'Webpack', [DOCS('https://webpack.js.org/concepts/')]],
  [['vite'], 'Vite', 'Vite (software)', [DOCS('https://vite.dev/guide/')]],
  [['redux'], 'Redux', 'Redux (JavaScript library)', [DOCS('https://redux.js.org/tutorials/essentials/part-1-overview-concepts')]],
  [['chatgpt', 'chat gpt'], 'ChatGPT', 'ChatGPT', []],
  [['salesforce'], 'Salesforce', 'Salesforce', [DOCS('https://trailhead.salesforce.com/')]],
  [['sap'], 'SAP', 'SAP', []],
  [['tableau'], 'Tableau', 'Tableau Software', []]
];

const INDEX = new Map<string, Tech>();
for (const [keys, name, title, learn] of LIST) for (const k of keys) INDEX.set(k, { name, title, learn });
// Said in Telugu or Hindi script.
const SCRIPT: Record<string, string> = {
  'పైథాన్': 'python', 'जावा': 'java', 'జావా': 'java', 'पायथन': 'python', 'యాంగ్యులర్': 'angular', 'ఆంగ్యులర్': 'angular', 'एंगुलर': 'angular', 'ऐंगुलर': 'angular',
  'రియాక్ట్': 'react', 'रिएक्ट': 'react', 'జావాస్క్రిప్ట్': 'javascript', 'जावास्क्रिप्ट': 'javascript', 'హెచ్‌టీఎంఎల్': 'html', 'एचटीएमएल': 'html',
  'ఎస్‌క్యూఎల్': 'sql', 'एसक्यूएल': 'sql', 'డాకర్': 'docker', 'डॉकर': 'docker', 'లినక్స్': 'linux', 'लिनक्स': 'linux', 'ఎక్సెల్': 'excel', 'एक्सेल': 'excel',
  'ఫ్లట్టర్': 'flutter', 'फ्लटर': 'flutter', 'కోట్లిన్': 'kotlin', 'कोटलिन': 'kotlin', 'టైప్‌స్క్రిప్ట్': 'typescript', 'टाइपस्क्रिप्ट': 'typescript'
};
for (const [k, v] of Object.entries(SCRIPT)) INDEX.set(k, INDEX.get(v)!);

const clean = (s: string) => s.toLowerCase().normalize('NFC').replace(/[?？!।,]/g, '').replace(/\s+/g, ' ').trim().replace(/^(?:the|a|an)\s+/, '');

/** The technology a topic names ("angular", "React JS", "node js framework"), or null. */
export function techOf(topic: string): Tech | null {
  const t = clean(topic);
  const bare = t.replace(/\s+(?:framework|technology|software|tool|library|platform|course|concept|in software|in programming|in computers)$/, '');
  return INDEX.get(t) ?? INDEX.get(bare) ?? INDEX.get(t.replace(/\s+/g, '')) ?? INDEX.get(bare.replace(/\s+/g, '')) ?? null;
}

/**
 * "learn Angular", "Angular tutorial", "python nerchukovali", "java kaise sikhe", "html classes": the technology,
 * or null when the sentence is not about learning one.
 */
export function learnTopic(question: string): Tech | null {
  const q = clean(question.replace(/^(?:hey |hi |ok )?(?:svara|swara)[, ]+/i, ''));
  const m = q.match(/^(?:how (?:to|do i|can i|should i) (?:learn|start|study)|learn|teach me|i want to learn|i wanna learn|where (?:to|can i) learn|tutorials? (?:for|on|of)|courses? (?:for|on)|classes (?:for|on))\s+(.+?)(?:\s+(?:from scratch|online|for free|free|for beginners|step by step|easily))?$/)
    ?? q.match(/^(.+?)\s+(?:tutorials?|course|courses|classes|training|nerchukovali|nerchukovadam ela|ela nerchukovali|nerpinchu|nerchukuntanu|sikhna hai|kaise sikhe|kaise seekhe|seekhna hai|sikhao)$/)
    ?? q.match(/^(.+?)\s*(?:నేర్చుకోవాలి|ఎలా నేర్చుకోవాలి|నేర్పించు|నేర్చుకోవడం ఎలా)$/u)
    ?? q.match(/^(.+?)\s*(?:कैसे सीखें|सीखना है|सिखाओ)$/u);
  return m ? techOf(m[1]) : null;
}

/** Video lessons in the asker's language. */
export function videoLessons(name: string, lang: 'en' | 'te' | 'hi'): { label: string; url: string } {
  const suffix = lang === 'te' ? ' tutorial in telugu' : lang === 'hi' ? ' tutorial in hindi' : ' tutorial for beginners';
  return { label: 'YouTube', url: 'https://www.youtube.com/results?search_query=' + encodeURIComponent(name + suffix) };
}

/** Words that are usually not about software inside a longer sentence ("take rest", "spring season", "100 ml"). */
const EVERYDAY = new Set(['rest', 'cloud', 'spring', 'express', 'flask', 'dart', 'excel', 'sap', 'oops', 'ionic', 'capacitor', 'node', 'rails', 'algorithm', 'algorithms', 'database', 'databases', 'android', 'ios', 'api', 'apis', 'http', 'https', 'xml', 'json']);
const KEYS_LONGEST = [...INDEX.keys()].sort((a, b) => b.length - a.length);
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** The technology a whole question is about ("angular lo component ante enti", "how to center a div in css"), or null. */
export function techIn(question: string): Tech | null {
  const q = ' ' + question.toLowerCase().normalize('NFC').replace(/[?？!।,]/g, ' ').replace(/\s+/g, ' ') + ' ';
  for (const k of KEYS_LONGEST) if (k.length >= 3 && !EVERYDAY.has(k) && new RegExp(`[\\s(]${esc(k)}[\\s)]`, 'u').test(q)) return INDEX.get(k)!;
  return null;
}

/** The technology's own documentation site (for searching only there), e.g. angular.dev, react.dev. */
export function docsSite(t: Tech): string | null {
  const official = t.learn.find(l => l.label === 'Official guide') ?? t.learn.find(l => l.label === 'MDN');
  try { return official ? new URL(official.url).hostname.replace(/^www\./, '') : null; } catch { return null; }
}
