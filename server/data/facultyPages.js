// Official faculty pages that scripts/collectProfessors.js reads, in the order
// they are read: IITs, then NITs, then IISc and the IIITs.
//
// domain: the institute's own domain. Only email addresses there are kept.
// mailDomain: a second official one, used only for email.
// formerDomain: an old one that its pages still show, so that its people aren't taken for visitors.
// departmentSites: true when each department has its own website, which names it at the top.
// noDepartments: true when its pages don't say who is in which department.
//         The field then comes from each person's own topics.
// moved: people its pages still list, and the newer page that shows where they work now.
//         Also a second spelling of someone's name, with their own page.
// pages:  [field, department, address, options]
//         field is AI, CSE, ECE, EE, ROB, ME, CE, CHE or OTHER. Leave field and
//         department empty on a page for the whole institute: they are then read
//         from each person's entry, and people outside engineering are skipped.
// options, only when a page can't be read without them:
//         card: the block around one person, such as '.faculty-card'
//         name: where the name is inside that block
//         links: for a bare list of names, what a link to a person's page looks like
//         letters: the page is split by first letter; {L} in the address is the letter
//         tables: the page is tables of names and titles under each department's name
//         section: only the part of the page under this heading: [what every heading starts with, this one's name]
//         until: only the part of the page before this heading, such as 'Former Faculty', or this tab: '#past'
//         sitemap: the page is a sitemap; what a person's address looks like, with their name in brackets
//         pages: how many numbered pages there are; {N} in the address is the number
//
// To add an institute or a department, add a line, then run:
//   npm run collect:professors -- <id>
const dept = (name) => `https://iitr.ac.in/Departments/${encodeURIComponent(name)}/People/Faculty`;
const jodhpur = (dept) => `https://iitj.ac.in/People/List?dept=${dept}&c=1c8346b0-07a4-401e-bce0-7f571bb4fabd&ln=en`;
const raipur = 'https://nitrr.ac.in/fac_rnc_new.php';

module.exports = [
  // ---------- IITs ----------
  { id: 'iitb', name: 'IIT Bombay', group: 'IIT', domain: 'iitb.ac.in', pages: [
    ['EE', 'Electrical Engineering', 'https://www.ee.iitb.ac.in/people/faculty/'],
    ['ME', 'Mechanical Engineering', 'https://www.me.iitb.ac.in/full-time-faculty'],
    ['CHE', 'Chemical Engineering', 'https://www.che.iitb.ac.in/faculty-directory'],
    ['CE', 'Civil Engineering', 'https://www.civil.iitb.ac.in/faculty'],
  ] },
  { id: 'iitd', name: 'IIT Delhi', group: 'IIT', domain: 'iitd.ac.in', pages: [
    ['CSE', 'Computer Science and Engineering', 'https://homecse.iitd.ac.in/faculty/', { until: 'Honorary Professors' }],
    ['AI', 'Yardi School of Artificial Intelligence', 'https://scai.iitd.ac.in/people'],
    ['EE', 'Electrical Engineering', 'https://ee.iitd.ac.in/faculty'],
    ['ME', 'Mechanical Engineering', 'https://mech.iitd.ac.in/faculty'],
  ] },
  { id: 'iitm', name: 'IIT Madras', group: 'IIT', domain: 'iitm.ac.in', moved: { 'Shyama Prasad Das': 'https://www.iitbbs.ac.in/index.php/faculty-members/' }, pages: [
    ['CSE', 'Computer Science and Engineering', 'https://www.cse.iitm.ac.in/outerfaculty.php'],
    ['AI', 'Wadhwani School of Data Science and AI', 'https://wsai.iitm.ac.in/faculty'],
    ['ME', 'Mechanical Engineering', 'https://mech.iitm.ac.in/faculty.php'],
  ] },
  { id: 'iitk', name: 'IIT Kanpur', group: 'IIT', domain: 'iitk.ac.in', moved: { 'Rajat Moona': 'https://iitgn.ac.in/faculty/cse/fac-rajat-moona' }, pages: [
    ['CSE', 'Computer Science and Engineering', 'https://www.cse.iitk.ac.in/pages/Faculty.html'],
    ['EE', 'Electrical Engineering', 'https://www.iitk.ac.in/ee/faculty', { card: '.border-bottom' }],
    ['ME', 'Mechanical Engineering', 'https://www.iitk.ac.in/me/people/faculty'],
  ] },
  { id: 'iitkgp', name: 'IIT Kharagpur', group: 'IIT', domain: 'iitkgp.ac.in', moved: { 'Amit Patra': 'https://www.iitbhu.ac.in/dept/eee/people/amitdir' }, pages: [
    ['CSE', 'Computer Science and Engineering', 'https://cse.iitkgp.ac.in/faculty4.php'],
    ['EE', 'Electrical Engineering', 'https://ee.iitkgp.ac.in/pages/people.html'],
  ] },
  { id: 'iitr', name: 'IIT Roorkee', group: 'IIT', domain: 'iitr.ac.in', pages: [
    ['CSE', 'Computer Science and Engineering', `${dept('Computer Science and Engineering Department')}/index.html`],
    ['ECE', 'Electronics and Communication Engineering', `${dept('Electronics and Communication Engineering Department')}/FACULTY%20MEMBERS.html`],
    ['EE', 'Electrical Engineering', `${dept('Electrical Engineering Department')}/index.html`],
    ['ME', 'Mechanical and Industrial Engineering', `${dept('Mechanical and Industrial Engineering Department')}/index.html`],
  ] },
  { id: 'iitg', name: 'IIT Guwahati', group: 'IIT', domain: 'iitg.ac.in', pages: [
    ['CSE', 'Computer Science and Engineering', 'https://www.iitg.ac.in/cse/CSE_FACULTY'],
    // Professors, associate professors and assistant professors.
    ['EE', 'Electronics and Electrical Engineering', 'https://www.iitg.ac.in/eee/faculties.php?nm=aEg5MG1PdU5iZGU3R0IyK2NGY1dwZz09'],
    ['EE', 'Electronics and Electrical Engineering', 'https://www.iitg.ac.in/eee/faculties.php?nm=eTVUdDl6Z0FmcVQ1SEcyK01yZmdMNU9QcjBqK3YwZ3ZER0lNV2lUOE16ND0='],
    ['EE', 'Electronics and Electrical Engineering', 'https://www.iitg.ac.in/eee/faculties.php?nm=YWMxbzJlQyt0THlxRm5YdGNuMWRIYlhxN2ZHMk01RlczcTZrZUlrWlYvYz0='],
    ['ME', 'Mechanical Engineering', 'https://www.iitg.ac.in/mech/faculty/', { until: '#visit' }],
  ] },
  { id: 'iith', name: 'IIT Hyderabad', group: 'IIT', domain: 'iith.ac.in', pages: [
    ['CSE', 'Computer Science and Engineering', 'https://cse.iith.ac.in/people/faculty.html', { until: 'Honorary Faculty' }],
    ['AI', 'Artificial Intelligence', 'https://ai.iith.ac.in/faculty/index.html'],
    ['EE', 'Electrical Engineering', 'https://ee.iith.ac.in/People/Faculty.html', { until: 'Distinguished Faculty' }],
    ['CHE', 'Chemical Engineering', 'https://che.iith.ac.in/people/faculty'],
  ] },
  { id: 'iitbhu', name: 'IIT (BHU) Varanasi', group: 'IIT', domain: 'iitbhu.ac.in', formerDomain: 'itbhu.ac.in', pages: [
    ['CSE', 'Computer Science and Engineering', 'https://www.iitbhu.ac.in/dept/cse/faculty'],
    ['ECE', 'Electronics Engineering', 'https://www.iitbhu.ac.in/dept/ece/faculty'],
    ['EE', 'Electrical Engineering', 'https://www.iitbhu.ac.in/dept/eee/faculty'],
    ['ME', 'Mechanical Engineering', 'https://www.iitbhu.ac.in/dept/mec/faculty'],
  ] },
  { id: 'iitism', name: 'IIT (ISM) Dhanbad', group: 'IIT', domain: 'iitism.ac.in', pages: [
    ['CSE', 'Computer Science and Engineering', 'https://www.iitism.ac.in/computer-science-and-engineering-faculty'],
    ['ECE', 'Electronics Engineering', 'https://www.iitism.ac.in/electronics-engineering-faculty'],
    ['EE', 'Electrical Engineering', 'https://www.iitism.ac.in/electrical-engineering-faculty'],
  ] },
  { id: 'iitgn', name: 'IIT Gandhinagar', group: 'IIT', domain: 'iitgn.ac.in', pages: [
    ['CSE', 'Computer Science and Engineering', 'https://iitgn.ac.in/faculty/cse'],
    ['EE', 'Electrical Engineering', 'https://iitgn.ac.in/faculty/ee'],
    ['ME', 'Mechanical Engineering', 'https://iitgn.ac.in/faculty/me'],
  ] },
  { id: 'iiti', name: 'IIT Indore', group: 'IIT', domain: 'iiti.ac.in', pages: [
    ['CSE', 'Computer Science and Engineering', 'https://cse.iiti.ac.in/people/faculty', { until: 'Visiting Faculty Members' }],
    ['EE', 'Electrical Engineering', 'https://ee.iiti.ac.in/people/faculty'],
  ] },
  { id: 'iitbbs', name: 'IIT Bhubaneswar', group: 'IIT', domain: 'iitbbs.ac.in', pages: [
    ['', '', 'https://www.iitbbs.ac.in/index.php/faculty-members/'],
  ] },
  { id: 'iitp', name: 'IIT Patna', group: 'IIT', domain: 'iitp.ac.in', pages: [
    ['CSE', 'Computer Science and Engineering', 'https://www.iitp.ac.in/departments/computer-science-engineering/faculty'],
    ['EE', 'Electrical Engineering', 'https://www.iitp.ac.in/departments/electrical-engineering/faculty'],
  ] },
  { id: 'iitpkd', name: 'IIT Palakkad', group: 'IIT', domain: 'iitpkd.ac.in', moved: { 'Satyajit Das': 'https://www.iitg.ac.in/cse/CSE_FACULTY' }, pages: [
    ['CSE', 'Computer Science and Engineering', 'https://cse.iitpkd.ac.in/faculty'],
    ['EE', 'Electrical Engineering', 'https://ee.iitpkd.ac.in/faculty'],
  ] },
  { id: 'iitjammu', name: 'IIT Jammu', group: 'IIT', domain: 'iitjammu.ac.in', pages: [
    ['', '', 'https://userlogin.iitjammu.ac.in/api/faculty/public'],
  ] },
  { id: 'iitdh', name: 'IIT Dharwad', group: 'IIT', domain: 'iitdh.ac.in', pages: [
    ['', '', 'https://www.iitdh.ac.in/faculty'],
  ] },
  { id: 'iitgoa', name: 'IIT Goa', group: 'IIT', domain: 'iitgoa.ac.in', pages: [
    ['CSE', 'Computer Science and Engineering', 'https://iitgoa.ac.in/cs-faculty/', { until: 'Former Faculty' }],
    ['EE', 'Electrical Engineering', 'https://iitgoa.ac.in/ee-faculty/'],
  ] },
  { id: 'iittp', name: 'IIT Tirupati', group: 'IIT', domain: 'iittp.ac.in', pages: [
    ['EE', 'Electrical Engineering', 'https://ee.iittp.ac.in/Faculty.html', { until: 'Adjunct Faculty' }],
  ] },
  { id: 'iitj', name: 'IIT Jodhpur', group: 'IIT', domain: 'iitj.ac.in', pages: [
    ['CSE', 'Computer Science and Engineering', jodhpur('computer-science-engineering')],
    ['EE', 'Electrical Engineering', jodhpur('electrical-engineering')],
    ['ME', 'Mechanical Engineering', jodhpur('mechanical-engineering')],
    ['CE', 'Civil and Infrastructure Engineering', jodhpur('civil-and-infrastructure-engineering')],
    ['CHE', 'Chemical Engineering', jodhpur('chemical-engineering')],
    ['OTHER', 'Bioscience and Bioengineering', jodhpur('bioscience-bioengineering')],
  ] },
  { id: 'iitmandi', name: 'IIT Mandi', group: 'IIT', domain: 'iitmandi.ac.in', pages: [
    ['', '', 'https://iitmandi.ac.in/allfaculty', { tables: true }],
  ] },

  // ---------- NITs ----------
  { id: 'nitt', name: 'NIT Tiruchirappalli', group: 'NIT', domain: 'nitt.edu', pages: [
    ['CSE', 'Computer Science and Engineering', 'https://www.nitt.edu/home/academics/departments/cse/faculty/', { links: '/departments/cse/faculty/\\w+/$' }],
    ['ECE', 'Electronics and Communication Engineering', 'https://www.nitt.edu/home/academics/departments/ece/faculty/', { links: '/departments/ece/faculty/\\w+/$' }],
    ['ME', 'Mechanical Engineering', 'https://www.nitt.edu/home/academics/departments/mech/faculty/', { links: '/departments/mech/faculty/\\w+/$' }],
  ] },
  { id: 'nitk', name: 'NITK Surathkal', group: 'NIT', domain: 'nitk.ac.in', mailDomain: 'nitk.edu.in', pages: [
    ['CSE', 'Computer Science and Engineering', 'https://cse.nitk.ac.in/people', { links: '/(?:faculty|professor)/[\\w-]+$' }],
    ['CSE', 'Information Technology', 'https://infotech.nitk.ac.in/faculty'],
    ['ECE', 'Electronics and Communication Engineering', 'https://ece.nitk.ac.in/faculty'],
    ['EE', 'Electrical and Electronics Engineering', 'https://eee.nitk.ac.in/faculty'],
    ['ME', 'Mechanical Engineering', 'https://mech.nitk.ac.in/people'],
  ] },
  { id: 'nitw', name: 'NIT Warangal', group: 'NIT', domain: 'nitw.ac.in', pages: [
    ['CSE', 'Computer Science and Engineering', 'https://www.nitw.ac.in/cse/people/?q=&ou=6&category=FACULTY&faculty_type=REGULAR'],
    ['ECE', 'Electronics and Communication Engineering', 'https://www.nitw.ac.in/ece/people/?q=&ou=9&category=FACULTY&faculty_type=REGULAR'],
    ['EE', 'Electrical Engineering', 'https://www.nitw.ac.in/ee/people/?q=&ou=8&category=FACULTY&faculty_type=REGULAR'],
  ] },
  { id: 'nitrkl', name: 'NIT Rourkela', group: 'NIT', domain: 'nitrkl.ac.in', pages: [
    ['CSE', 'Computer Science and Engineering', 'https://www.nitrkl.ac.in/CS/Faculty?SearchAlpha={L}', { letters: true }],
    ['ECE', 'Electronics and Communication Engineering', 'https://www.nitrkl.ac.in/EC/Faculty?SearchAlpha={L}', { letters: true }],
    ['EE', 'Electrical Engineering', 'https://www.nitrkl.ac.in/EE/Faculty?SearchAlpha={L}', { letters: true }],
  ] },
  { id: 'mnnit', name: 'MNNIT Allahabad', group: 'NIT', domain: 'mnnit.ac.in', moved: { 'Sachin Kadam': 'https://ece.nitk.ac.in/professor/sachin-kadam' }, pages: [
    ['CSE', 'Computer Science and Engineering', 'https://www.mnnit.ac.in/index.php/computer-science-engg/'],
    ['ECE', 'Electronics and Communication Engineering', 'https://www.mnnit.ac.in/index.php/electronics-comm-engg/'],
    ['EE', 'Electrical Engineering', 'https://www.mnnit.ac.in/index.php/electrical-engineering/'],
  ] },
  { id: 'mnit', name: 'MNIT Jaipur', group: 'NIT', domain: 'mnit.ac.in', pages: [
    ['CSE', 'Computer Science and Engineering', 'https://www.mnit.ac.in/dept_cse/people.php', { until: '#pills-5' }],
    ['ECE', 'Electronics and Communication Engineering', 'https://www.mnit.ac.in/dept_ece/people.php', { until: '#pills-5' }],
    ['EE', 'Electrical Engineering', 'https://www.mnit.ac.in/dept_ee/people.php', { until: '#pills-5' }],
  ] },
  { id: 'manit', name: 'MANIT Bhopal', group: 'NIT', domain: 'manit.ac.in', pages: [
    ['CSE', 'Computer Science and Engineering', 'https://www.manit.ac.in/computer-science-engineering-department-0'],
    ['ECE', 'Electronics and Communication Engineering', 'https://www.manit.ac.in/content/electronics-communication-engineering'],
    ['EE', 'Electrical Engineering', 'https://www.manit.ac.in/content/electrical-engineering'],
    ['ME', 'Mechanical Engineering', 'https://www.manit.ac.in/content/mechanical-engineering'],
  ] },
  { id: 'nitjsr', name: 'NIT Jamshedpur', group: 'NIT', domain: 'nitjsr.ac.in', pages: [
    ['', '', 'https://www.nitjsr.ac.in/backend/api/people/faculty?dept=all'],
  ] },
  { id: 'nitkkr', name: 'NIT Kurukshetra', group: 'NIT', domain: 'nitkkr.ac.in', pages: [
    ['CSE', 'Computer Engineering', 'https://nitkkr.ac.in/faculty/'],
    ['ECE', 'Electronics and Communication Engineering', 'https://nitkkr.ac.in/faculty-4/'],
    ['EE', 'Electrical Engineering', 'https://nitkkr.ac.in/faculty-elec/'],
  ] },
  { id: 'nitdgp', name: 'NIT Durgapur', group: 'NIT', domain: 'nitdgp.ac.in', pages: [
    ['CSE', 'Computer Science and Engineering', 'https://nitdgp.ac.in/department/computer-science-engineering/faculty-1'],
    ['ECE', 'Electronics and Communication Engineering', 'https://nitdgp.ac.in/department/electronics-and-communication-engineering/faculty-6'],
    ['EE', 'Electrical Engineering', 'https://nitdgp.ac.in/department/electrical-engineering/faculty-7'],
  ] },
  { id: 'svnit', name: 'SVNIT Surat', group: 'NIT', domain: 'svnit.ac.in', pages: [
    ['CSE', 'Computer Science and Engineering', 'https://www.svnit.ac.in/web/department/computer/faculty.php'],
    ['ECE', 'Electronics Engineering', 'https://www.svnit.ac.in/web/department/Electronics/faculty.php'],
    ['EE', 'Electrical Engineering', 'https://www.svnit.ac.in/web/department/Electrical/faculty.php'],
  ] },
  { id: 'nits', name: 'NIT Silchar', group: 'NIT', domain: 'nits.ac.in', departmentSites: true, pages: [
    ['', '', 'https://www.nits.ac.in/more/faculty-list'],
  ] },
  { id: 'nitj', name: 'NIT Jalandhar', group: 'NIT', domain: 'nitj.ac.in', pages: [
    ['CSE', 'Computer Science and Engineering', 'https://www.nitj.ac.in/api/dept/cse/Faculty'],
    ['CSE', 'Information Technology', 'https://www.nitj.ac.in/api/dept/it/Faculty'],
    ['ECE', 'Electronics and Communication Engineering', 'https://www.nitj.ac.in/api/dept/ece/Faculty'],
    ['EE', 'Electrical Engineering', 'https://www.nitj.ac.in/api/dept/ee/Faculty'],
  ] },
  { id: 'nitsri', name: 'NIT Srinagar', group: 'NIT', domain: 'nitsri.ac.in', moved: { 'Veningston K': 'https://cse.nitk.ac.in/faculty/veningston-k' }, pages: [
    ['CSE', 'Computer Science and Engineering', 'https://nitsri.ac.in/Pages/FacultyList.aspx?nDeptID=cs'],
    ['CSE', 'Information Technology', 'https://nitsri.ac.in/Pages/FacultyList.aspx?nDeptID=i'],
    ['ECE', 'Electronics and Communication Engineering', 'https://nitsri.ac.in/Pages/FacultyList.aspx?nDeptID=ec'],
    ['EE', 'Electrical Engineering', 'https://nitsri.ac.in/Pages/FacultyList.aspx?nDeptID=g'],
  ] },
  { id: 'nitdelhi', name: 'NIT Delhi', group: 'NIT', domain: 'nitdelhi.ac.in', pages: [
    ['', '', 'https://faculty.nitdelhi.ac.in/'],
  ] },
  { id: 'nita', name: 'NIT Agartala', group: 'NIT', domain: 'nita.ac.in', pages: [
    ['CSE', 'Computer Science and Engineering', 'https://www.nita.ac.in/Department/Department_FacultyList.aspx?nDeptID=caasa'],
    ['ECE', 'Electronics and Communication Engineering', 'https://www.nita.ac.in/Department/Department_FacultyList.aspx?nDeptID=caase'],
    ['ECE', 'Electronics and Instrumentation Engineering', 'https://www.nita.ac.in/Department/Department_FacultyList.aspx?nDeptID=caasg'],
    ['EE', 'Electrical Engineering', 'https://www.nita.ac.in/Department/Department_FacultyList.aspx?nDeptID=caasc'],
    ['ME', 'Mechanical Engineering', 'https://www.nita.ac.in/Department/Department_FacultyList.aspx?nDeptID=caasi'],
    ['CE', 'Civil Engineering', 'https://www.nita.ac.in/Department/Department_FacultyList.aspx?nDeptID=caaqm'],
    ['CHE', 'Chemical Engineering', 'https://www.nita.ac.in/Department/Department_FacultyList.aspx?nDeptID=caaqs'],
    ['OTHER', 'Production Engineering', 'https://www.nita.ac.in/Department/Department_FacultyList.aspx?nDeptID=caaqo'],
    ['OTHER', 'Bio Engineering', 'https://www.nita.ac.in/Department/Department_FacultyList.aspx?nDeptID=caaqq'],
  ] },
  { id: 'nitrr', name: 'NIT Raipur', group: 'NIT', domain: 'nitrr.ac.in', pages: [
    ['CSE', 'Computer Science and Engineering', raipur, { section: ['Name of Department:', 'cse'], name: 'td' }],
    ['CSE', 'Information Technology', raipur, { section: ['Name of Department:', 'it'], name: 'td' }],
    ['CSE', 'Computer Applications', raipur, { section: ['Name of Department:', 'mca'], name: 'td' }],
    ['ECE', 'Electronics and Communication Engineering', raipur, { section: ['Name of Department:', 'electronics'], name: 'td' }],
    ['EE', 'Electrical Engineering', raipur, { section: ['Name of Department:', 'electrical'], name: 'td' }],
    ['ME', 'Mechanical Engineering', raipur, { section: ['Name of Department:', 'mechanical'], name: 'td' }],
    ['CE', 'Civil Engineering', raipur, { section: ['Name of Department:', 'civil'], name: 'td' }],
    ['CHE', 'Chemical Engineering', raipur, { section: ['Name of Department:', 'chemical'], name: 'td' }],
    ['OTHER', 'Biomedical Engineering', raipur, { section: ['Name of Department:', 'biomedical'], name: 'td' }],
    ['OTHER', 'Biotechnology', raipur, { section: ['Name of Department:', 'biotechnology'], name: 'td' }],
    ['OTHER', 'Metallurgical and Materials Engineering', raipur, { section: ['Name of Department:', 'metallurgy'], name: 'td' }],
    ['OTHER', 'Mining Engineering', raipur, { section: ['Name of Department:', 'mining'], name: 'td' }],
  ] },
  { id: 'nitm', name: 'NIT Meghalaya', group: 'NIT', domain: 'nitm.ac.in', pages: [
    ['CSE', 'Computer Science and Engineering', 'https://www.nitm.ac.in/department.php?dept=computer-science-and-engineering'],
    ['EE', 'Electrical Engineering', 'https://www.nitm.ac.in/department.php?dept=electrical-engineering'],
  ] },
  { id: 'nitgoa', name: 'NIT Goa', group: 'NIT', domain: 'nitgoa.ac.in', pages: [
    ['CSE', 'Computer Science and Engineering', 'https://www.nitgoa.ac.in/People/frontend/people_faculty.html'],
  ] },
  { id: 'nitn', name: 'NIT Nagaland', group: 'NIT', domain: 'nitnagaland.ac.in', pages: [
    ['CSE', 'Computer Science and Engineering', 'https://www.nitnagaland.ac.in/index.php/cse-people/cse-faculty'],
  ] },
  { id: 'nitskm', name: 'NIT Sikkim', group: 'NIT', domain: 'nitsikkim.ac.in', moved: { 'Md. Sarfaraj Alam Ansari': 'https://nitdgp.ac.in/department/computer-science-engineering/faculty-1/md-sarfaraj-alam-ansari' }, pages: [
    ['CSE', 'Computer Science and Engineering', 'https://cse.nitsikkim.ac.in/people.php'],
    ['ECE', 'Electronics and Communication Engineering', 'https://ece.nitsikkim.ac.in/people.php'],
  ] },
  { id: 'nitmz', name: 'NIT Mizoram', group: 'NIT', domain: 'nitmz.ac.in', pages: [
    ['CSE', 'Computer Science and Engineering', 'https://nitmz.ac.in/department/computer-science-engineering/faculty/'],
    ['ECE', 'Electronics and Communication Engineering', 'https://nitmz.ac.in/department/electronics-and-communication-engineering/faculty/'],
    ['EE', 'Electrical Engineering', 'https://nitmz.ac.in/department/electrical-engineering/faculty/'],
    ['ME', 'Mechanical Engineering', 'https://nitmz.ac.in/department/mechanical-engineering/faculty/'],
  ] },

  // ---------- IISc and IIITs ----------
  { id: 'iisc', name: 'IISc Bengaluru', group: 'IISc', domain: 'iisc.ac.in', pages: [
    ['CSE', 'Computer Science and Automation', 'https://www.csa.iisc.ac.in/people-all/faculty/'],
    ['AI', 'Computational and Data Sciences', 'https://cds.iisc.ac.in/people-all/faculty/'],
    ['ECE', 'Electrical Communication Engineering', 'https://ece.iisc.ac.in/faculty/'],
    ['EE', 'Electrical Engineering', 'https://ee.iisc.ac.in/faculty-2/'],
    ['ME', 'Mechanical Engineering', 'https://mecheng.iisc.ac.in/people/faculty/'],
  ] },
  { id: 'iiith', name: 'IIIT Hyderabad', group: 'IIIT', domain: 'iiit.ac.in', noDepartments: true, pages: [
    // The list itself is paged by a script. robots.txt points to this sitemap.
    ['', '', 'https://www.iiit.ac.in/faculty-sitemap.xml', { sitemap: '/faculty/([a-z0-9-]+)/$' }],
  ] },
  { id: 'iiitd', name: 'IIIT Delhi', group: 'IIIT', domain: 'iiitd.ac.in', pages: [
    ['', '', 'https://iiitd.ac.in/people/faculty'],
  ] },
  { id: 'iiitb', name: 'IIIT Bangalore', group: 'IIIT', domain: 'iiitb.ac.in', moved: { 'Chandrashekhar Ramanathan': 'https://www.iiitb.ac.in/faculty/chandrashekar-ramanathan' }, pages: [
    ['CSE', 'Computer Science and Engineering', 'https://cse.iiitb.ac.in/faculty/'],
    ['AI', 'Data Science and Artificial Intelligence', 'https://dsai.iiitb.ac.in/faculty/', { until: 'Retired faculty' }],
    ['ECE', 'Electronics and Communication Engineering', 'https://ece.iiitb.ac.in/faculty/'],
    ['', '', 'https://www.iiitb.ac.in/faculty'], // the same people, with email and their own pages
  ] },
  { id: 'iiita', name: 'IIIT Allahabad', group: 'IIIT', domain: 'iiita.ac.in', pages: [
    ['', '', 'https://www.iiita.ac.in/faculty'],
    ['', '', 'https://www.iiita.ac.in/faculty?page={N}', { pages: 3 }],
  ] },
  { id: 'iiitdm', name: 'IIITDM Kancheepuram', group: 'IIIT', domain: 'iiitdm.ac.in', noDepartments: true, pages: [
    ['', '', 'https://www.iiitdm.ac.in/people/faculty'],
  ] },
  { id: 'iiitdmj', name: 'IIITDM Jabalpur', group: 'IIIT', domain: 'iiitdmj.ac.in', pages: [
    ['', '', 'http://faculty.iiitdmj.ac.in/'],
  ] },
  { id: 'iiits', name: 'IIIT Sri City', group: 'IIIT', domain: 'iiits.ac.in', mailDomain: 'iiits.in', noDepartments: true, moved: { 'Girish G N': 'https://www.iiitdwd.ac.in/academics/faculty/', 'Kamalakanta Sethi': 'https://erp.nitw.ac.in/ext/profile/cs-kamalakanta', 'Nikhil Tripathi': 'https://www.iitism.ac.in/faculty-details?faculty=nikhiltripathi' }, pages: [
    ['', '', 'https://iiits.ac.in/people/regular-faculty/'],
  ] },
  { id: 'iiitk', name: 'IIIT Kottayam', group: 'IIIT', domain: 'iiitkottayam.ac.in', noDepartments: true, pages: [
    ['', '', 'https://www.iiitkottayam.ac.in/people/faculty/'],
  ] },
  { id: 'iiitdwd', name: 'IIIT Dharwad', group: 'IIIT', domain: 'iiitdwd.ac.in', pages: [
    ['', '', 'https://www.iiitdwd.ac.in/academics/faculty/'],
  ] },
  { id: 'iiitv', name: 'IIIT Vadodara', group: 'IIIT', domain: 'iiitvadodara.ac.in', pages: [
    ['', '', 'https://iiitvadodara.ac.in/faculty/'],
  ] },
  { id: 'iiitkalyani', name: 'IIIT Kalyani', group: 'IIIT', domain: 'iiitkalyani.ac.in', noDepartments: true, pages: [
    ['', '', 'https://iiitkalyani.ac.in/faculty'],
  ] },
  { id: 'iiitr', name: 'IIIT Raichur', group: 'IIIT', domain: 'iiitr.ac.in', pages: [
    ['', '', 'https://iiitr.ac.in/faculty'],
  ] },
  { id: 'iiitbh', name: 'IIIT Bhagalpur', group: 'IIIT', domain: 'iiitbh.ac.in', pages: [
    ['', '', 'https://www.iiitbh.ac.in/faculty'],
  ] },
  { id: 'iiitl', name: 'IIIT Lucknow', group: 'IIIT', domain: 'iiitl.ac.in', noDepartments: true, moved: { 'Abhinesh Kaushik': 'http://www.mnnit.ac.in/profile/abhinesh' }, pages: [
    ['', '', 'https://iiitl.ac.in/index.php/faculty/', { card: '.gdlr-core-personnel-list' }],
  ] },
  { id: 'iiitranchi', name: 'IIIT Ranchi', group: 'IIIT', domain: 'iiitranchi.ac.in', noDepartments: true, pages: [
    ['', '', 'https://iiitranchi.ac.in/faculty.aspx'],
  ] },
];
