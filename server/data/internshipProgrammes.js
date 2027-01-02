// Official research and training programmes, read from the institutes' own pages.
//
// pages:     read and searched together; the first is the official listing.
// about:     has to be on the page, or the page has changed and is left alone.
// deadline:  finds the closing date, which goes in the (…) marked DATE. Only a
//            date still to come is shown. Past dates mean this round is closed.
// soon/open: what the page says when there is no date to find. The matched
//            words are shown as they are.
// pay, eligibility: the page's words, if it states them. unpaid: it says there is no stipend.
// mode:      remote or hybrid, if it isn't on-site.
// opensBefore: days before the deadline that applications open, when the page
//            gives next year's date long in advance.
//
// Only programmes in India that undergraduates can join. Most open between
// January and April; until then their pages show last year's date and they stay hidden.
// To add one, copy an entry, then run: npm run refresh:opportunities
module.exports = [
  {
    id: 'jncasr-srfp',
    title: 'Summer Research Fellowship Programme (SRFP)',
    organisation: 'JNCASR',
    fields: ['AI', 'ECE'],
    location: 'Bengaluru, India',
    pages: ['https://www.jncasr.ac.in/academic/fandeprogrammes/srfp', 'https://www.jncasr.ac.in/fandeprogrammes'],
    about: /Summer Research Fellowship/i,
    deadline: /Admissions for SRFP[\s\S]{0,160}?Last date for submission of online applications:\s*(DATE)/gi,
    pay: /fellowship of (₹[\d,]+ per month)/i,
    eligibility: /First, second or third year of B\.S\.\/B\.E\.\/B\.Tech\.[^\n]*/i,
  },
  {
    id: 'jncasr-nesrf',
    title: 'North-East Summer Research Fellowship (NE-SRF)',
    organisation: 'JNCASR',
    fields: ['AI', 'ECE'],
    location: 'Bengaluru, India',
    pages: ['https://www.jncasr.ac.in/fandeprogrammes'],
    about: /North-East Summer Research Fellowship/i,
    deadline: /North-East Summer Research Fellowship opportunity[\s\S]{0,200}?Last date for submission of online applications:\s*(DATE)/gi,
    eligibility: /students domicile from the seven sister states of Northeast India/i,
  },
  {
    id: 'iitk-surge',
    title: 'SURGE: Students-Undergraduate Research Graduate Excellence',
    organisation: 'IIT Kanpur',
    fields: ['AI', 'CSE', 'ECE', 'EE'],
    location: 'Kanpur, India',
    pages: ['https://iitk.ac.in/ooa/surge/'],
    about: /SURGE is an internship Program of IIT Kanpur/i,
    soon: /Applications for the next cycle will open soon/i,
    pay: /Stipend\s+(₹[\d,]+)/,
    eligibility: /B\.Tech \/ B\.E\. \/ B\.Arch \/ BS - V\/VI sem(?:; Five-year Dual Degree - V\/VI sem)?/i,
  },
  {
    id: 'cmi-cs',
    title: 'Computer Science summer internship',
    organisation: 'Chennai Mathematical Institute',
    fields: ['CSE'],
    location: 'Chennai, India',
    pages: ['https://www.cmi.ac.in/admissions/internships.php'],
    about: /internships at CMI/i,
    deadline: /deadline to apply for Computer Science\s+internships[\s\S]{0,40}? is\s+(DATE)/gi,
  },
  {
    id: 'isro-internship',
    title: 'ISRO internship and student project trainee schemes',
    organisation: 'ISRO, Department of Space',
    fields: ['CSE', 'ECE', 'EE'],
    location: 'ISRO centres across India',
    pages: ['https://www.isro.gov.in/InternshipAndProjects.html'],
    about: /INTERNSHIP SCHEME/i,
    open: /The internship\/ project work will be allotted based on[^.\n]*/i,
    unpaid: /shall not be eligible for any stipend/i,
    eligibility: /minimum of 60% or a CGPA of 6\.32 on a scale of 10/i,
  },
  {
    id: 'barc-training',
    title: 'Practical training and project work',
    organisation: 'BARC',
    fields: ['CSE', 'ECE', 'EE'],
    location: 'Mumbai, India',
    pages: ['https://www.barc.gov.in/student/'],
    about: /Practical Training\/Project Work opportunities in BARC/i,
    open: /Practical Training\/Project Work opportunities in BARC for Science and Engineering[^.\n]*/i,
    eligibility: /eligible bonafide meritorious \(60% and above, no backlogs\) students[^.\n]{0,90}engineering/i,
  },
  {
    id: 'iisc-cni',
    title: 'Research Intern, Centre for Networked Intelligence',
    organisation: 'IISc Bengaluru',
    fields: ['CSE', 'AI'],
    location: 'Bengaluru, India',
    pages: ['https://cni.iisc.ac.in/opportunities/research-intern/'],
    about: /Research Intern Opportunity/i,
    soon: /please check this page later for the online application link for Summer Internship/i,
    open: /apply (?:online|here|using)[^.\n]*/i,
  },
  {
    id: 'iitkgp-grishma',
    title: 'GRISHMA undergraduate summer research internship',
    organisation: 'IIT Kharagpur',
    fields: ['AI', 'CSE', 'ECE', 'EE', 'ME', 'CE', 'CHE'],
    location: 'Kharagpur, India',
    pages: ['https://kriti.iitkgp.ac.in/programs/grishma'],
    about: /GRISHMA/,
    deadline: /Applications Close\s+(DATE)/gi,
    pay: /Fellowship of (up to INR [\d,]+ per month)/i,
    eligibility: /undergraduate students \(3rd year and above\)[^.\n]*/i,
  },
  {
    id: 'iitm-wsai',
    title: 'WSAI summer internship',
    organisation: 'IIT Madras, Wadhwani School of Data Science and AI',
    fields: ['AI'],
    location: 'Chennai, India',
    pages: ['https://wsai.iitm.ac.in/internships/'],
    about: /WSAI Summer Internships/i,
    deadline: /Application deadline:\s*(DATE)/gi,
    eligibility: /pre-final year of their 4-year Under graduation/i,
  },
  {
    id: 'iiitb-srip',
    title: 'Summer Research Internship Programme (SRIP)',
    organisation: 'IIIT Bangalore',
    fields: ['AI', 'CSE', 'ECE'],
    location: 'Bengaluru, India',
    mode: 'hybrid',
    pages: ['https://www.iiitb.ac.in/summer-internship'],
    about: /Summer Research Internship Program/i,
    deadline: /Last Date to Apply\s+(DATE)/gi,
    eligibility: /Students who have completed \(or completing\) 2nd Year in BE\/BTech[^.\n]*/i,
  },
];
