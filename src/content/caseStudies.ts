/**
 * Case studies: one achievement each, told as a story. A role page
 * (/work/[slug]/) is the summary of a job; a case study
 * (/work/[slug]/[study]/) is one thing done in it.
 *
 * Every fact here comes from Derek: his resumes, or his answers in an
 * interview. A study marked `draft` is still missing parts of its story; the
 * page shows where they will go, and it is kept out of the sitemap and out of
 * search until the flag comes off.
 */

import type { SchematicId } from "@/components/Schematic";
import { facts } from "./facts";

/** A figure for the top of a study: "15.1%" to "98.3%", or a single value. */
export type StudyStat = { from?: string; to: string; text: string };

/** A before-and-after chart: each row is a labelled bar, as a share of the widest. */
export type StudyChart = { title: string; rows: { label: string; value: string; width: number; result?: boolean }[] };

/** One call he made: the principle in a line, the story, and the option he turned down beside the one he took. */
export type Decision = {
  title: string;
  principle: string;
  paragraphs: string[];
  temptation: { title: string; body: string };
  call: { title: string; body: string };
  chart?: StudyChart;
};

export type CaseStudy = {
  /** The line schematic that stands for this story (components/Schematic). */
  art?: SchematicId;
  /** The role page it belongs to: a chapter slug from content/site. */
  chapter: string;
  slug: string;
  /** "How I…", in his voice. */
  title: string;
  summary: string;
  /** One line for cards that link here. */
  teaser: string;
  meta: { company: string; role: string; team?: string; when: string };
  stats: StudyStat[];
  /** The whole story in four short cards. */
  short?: { context: string; problem: string; did: string; impact: string };
  /** The problem and what it cost. */
  problem?: { heading: string; paragraphs: string[]; costHeading?: string; cost?: string[]; chart?: StudyChart };
  decisions: Decision[];
  /** What changed, what lasted, what he would and would not do again. */
  results?: { heading: string; paragraphs: string[] }[];
  /** A block of cards between the problem and the decisions: the hard parts of what was built, each with a figure where there is one. */
  inside?: { label: string; heading: string; intro?: string; items: { figure?: string; name: string; body: string }[] };
  /** The step-by-step system diagram to show under "How it works" (a key of `architectures` in content/positions). */
  diagram?: string;
  /** Shown among the selected case studies on the home page. */
  featured?: boolean;
  /** Still missing parts of its story. */
  draft?: boolean;
};

export const caseStudies: CaseStudy[] = [
  {
    chapter: "marine-corps",
    slug: "parts-backlog",
    art: "parts-backlog",
    title: "How I cleared a three-year parts backlog in Marine aviation",
    summary:
      "Life support parts were coded at priority 9 in the supply system when the rules said priority 3. I proved it, supply changed the code, and parts ready for issue went from 15.1% to 98.3%.",
    teaser: "A three-year backlog, one wrong priority code, and parts ready for issue from 15.1% to 98.3%.",
    meta: {
      company: "United States Marine Corps · Aviation logistics",
      role: "Senior Production Manager",
      team: "60 people across five divisions",
      when: "Nov 2017 – Mar 2019 · Craven County, North Carolina",
    },
    stats: [
      { from: "15.1%", to: "98.3%", text: "of parts ready for issue" },
      { from: "36", to: "3 months", text: "to reliably replenish a part" },
      { from: "3 days", to: "0", text: "of standing downtime for the customer" },
      { to: "$1.4M", text: "in assets under my control" },
    ],
    short: {
      context: "I was production control chief at a Marine logistics squadron in North Carolina: 60 people across five divisions, supporting seven squadrons and about 95 active aircraft.",
      problem: "The life support shops had **no ready-for-issue stock**. Only 15.1% of parts were ready, the backlog was three years deep, and the team was cannibalizing incoming assemblies to finish the ones in work.",
      did: "I traced it to the supply system, where life support parts were coded at **priority 9** when they should have been **priority 3**, proved it in supply’s own publications, and trained the inspectors needed to sign the work.",
      impact: "Parts ready for issue rose to 98.3%, time to replenish fell from 36 months to 3, and the three-day wait ended.",
    },
    problem: {
      heading: "A backlog three years deep",
      paragraphs: [
        "When I arrived at a Marine logistics squadron in North Carolina, its life support shops supported **seven squadrons and about 95 active aircraft**. They had **no stock of ready-for-issue assemblies**. When a squadron turned in an oxygen regulator, an ejection seat, a parachute, a life raft or a life vest for its periodic maintenance, there was nothing on the shelf to hand back in its place.",
        "To keep work moving, the team was **cannibalizing good parts** from each assembly that came in and using them to finish the assemblies already in work. Every repair was paid for by taking another unit apart.",
        "This equipment matters more than its size suggests. Any one piece can ground an aircraft: **a jet can’t fly without an ejection seat**, even when everything else about it is whole.",
        "The shops carried all of this while I also helped one squadron retire its last six EA-6B Prowlers.",
      ],
      costHeading: "What it cost",
      cost: [
        "Whenever a deployment or detachment came up, a squadron was authorized a 10% pool of spare assets to take with it. **The shops couldn’t provide it.**",
      ],
      chart: {
        title: "Parts ready for issue",
        rows: [
          { label: "When I took over", value: "15.1%", width: 15.1 },
          { label: "After", value: "98.3%", width: 98.3, result: true },
        ],
      },
    },
    decisions: [
      {
        title: "Reconcile every line",
        principle: "Stop working around the shortage and find out why it exists.",
        paragraphs: [
          "The outstanding workload ran to pages upon pages. As production control chief, I went through it item by item and reconciled each one. The pattern was simple: **the parts weren’t arriving**.",
          "The reason was in the supply system. These essential parts were being ordered at **priority 9**. Priority depends on what a part is and where the unit is: a unit in a hot deployment such as Afghanistan gets priority 1, and a forward-deployed unit outside a contested area gets priority 2. Life support equipment should default to **priority 3**, because any one part can ground an aircraft.",
        ],
        temptation: {
          title: "Keep cannibalizing",
          body: "Take good parts from the assemblies coming in to finish the ones already in work, and treat the backlog as the normal state of the shop.",
        },
        call: {
          title: "Go through the workload one item at a time",
          body: "Pages of outstanding work, reconciled line by line, until the cause showed: parts for this equipment were coded at the wrong priority.",
        },
      },
      {
        title: "Prove it in their book",
        principle: "Make the case in the other side’s own rules.",
        paragraphs: [
          "I pulled our own regulations first: the NAVSEA messages and the relevant passages of NAVAIR 4790. **That didn’t convince supply.**",
          "So I went to supply’s own publications and showed them, in their words, that life support equipment carries a default priority of 3.",
          "There was **considerable pushback**. I had to go up supply’s chain of command and, in the end, convince the civilian contractors who were its subject matter experts. Once they were convinced, the change was rapid: they changed the hard-coded priority for our parts, and **the tap turned on**. Parts started arriving.",
        ],
        temptation: {
          title: "Argue it from our rulebook",
          body: "Our maintenance regulations already said what the priority should be. Quoting them to supply changed nothing.",
        },
        call: {
          title: "Find it in supply’s own publications",
          body: "The same rule, in the document they answered to. They changed the hard-coded value.",
        },
        chart: {
          title: "Time to reliably replenish a part",
          rows: [
            { label: "Before", value: "36 months", width: 100 },
            { label: "After", value: "3 months", width: 8.3, result: true },
          ],
        },
      },
      {
        title: "Build the people to sign the work",
        principle: "Parts only help if there are people qualified to release what they build.",
        paragraphs: [
          "Parts were half of it. The Naval Aviation Maintenance Program requires qualified inspectors to sign work off, and the shops had **one quality assurance representative** for all of it.",
          "I mentored and trained Marines through their inspector and quality assurance certifications: **four quality assurance representatives and six inspectors**. We went from one to one in every work center, myself included.",
          "With parts coming in and the people to certify the work, we could finish assemblies, make up the shortfall, and build the **10% pool of ready-for-issue assets** the flightline units were owed.",
        ],
        temptation: {
          title: "Rely on the one inspector we had",
          body: "Every sign-off waited on a single person, however many parts arrived.",
        },
        call: {
          title: "A quality assurance representative in every work center",
          body: "Four trained and certified, with six more inspectors, so no work center waited on another.",
        },
      },
    ],
    results: [
      {
        heading: "What changed",
        paragraphs: [
          "It took about the length of my time as senior production manager. By the time I changed roles, **the shops were humming**: parts ready for issue had gone from 15.1% to 98.3%, and the standing three-day wait was gone.",
          "The other measure is time to reliably replenish, the figure naval aviation’s AIRSpeed program uses to assess a workload: how long, on average, it takes to reliably replace a part. It had been **three years**. It came down to **three months**.",
        ],
      },
      {
        heading: "What came next",
        paragraphs: [
          "When I moved up to senior operations manager, I kept building the shops’ certifications, and I sat on the board of the ammunition and explosives certification program.",
        ],
      },
      {
        heading: "What lasted",
        paragraphs: [
          "It held for as long as I was there. The unit has since changed over to F-35s, so I can’t say which of the processes survived.",
        ],
      },
      {
        heading: "What I’d do again",
        paragraphs: ["Looking back, I don’t know that I would do much differently. It is **one of my proudest accomplishments**."],
      },
    ],
    featured: true,
  },
  {
    chapter: "rallypay",
    slug: "card-testing",
    art: "card-testing",
    title: "How I cut card-testing attacks 99% at RallyPay",
    summary:
      "Thousands of public donation pages made RallyPay an easy target for card testers. I designed a service that scores every transaction, and new attacks fell 99% without adding a fee to each donation.",
    teaser: "A transaction-scoring service that cut card-testing attacks 99% and chargebacks 32%, without a per-transaction fee.",
    meta: {
      company: "RallyPay · Payment facilitator",
      role: "Chief Operating Officer",
      team: "About 30 people across two engineering teams and customer success",
      when: "2024",
    },
    stats: [
      { to: "−99%", text: "new card-testing attacks, against the height of the first" },
      { to: "−32%", text: "chargebacks" },
      { to: "5–10¢", text: "per transaction that a bought fraud service would have added" },
      { to: "~6 months", text: "of iteration to get there" },
    ],
    short: {
      context:
        "RallyPay was a payment facilitator for political candidates, non-profits and their vendors. I was COO and its only product person, running about 30 people across two engineering teams and customer success.",
      problem:
        "**Thousands of public donation pages** where anyone could post a payment. Card testers ran tens of thousands of attempts through them, and we had no way to see an attack while it was happening.",
      did: "I designed a service that **scores every transaction** and then approves it, queues it for a person to review, or rejects it, with the dashboards and reporting to spot an attack. My engineering teams built it.",
      impact: "New attacks fell **99%** and chargebacks **32%**. The card testers moved on to softer targets.",
    },
    problem: {
      heading: "An attack we couldn’t see",
      paragraphs: [
        "RallyPay was a payment facilitator. Its customers were mostly political candidates, non-profit organizations and their vendors. We processed donations across many channels, digital, telemarketing and physical mail, and gave campaigns the tools to manage their fundraising.",
        "The feature that made us useful also made us a target. A candidate could start taking donations quickly by sending donors to a donation page we hosted. That left **thousands of public pages where anyone could post a payment**.",
        "Card testers use pages like these to find out which stolen card numbers still work. An attack showed up as **tens of thousands of attempts**, with a few successful charges buried among pages of failed ones.",
        "We had **no metric that told us we were under attack**, and no dashboard to spot one. We first heard about it from our customers.",
      ],
      costHeading: "What it cost",
      cost: [
        "Each failed attempt cost a couple of cents. Each success was a ticking time bomb: a charge that could come back as a chargeback, with a fee of about $15 that was passed on to the customer.",
        "Customer success was swamped. So was I, hunting for the successful charges so we could refund them before they became chargebacks.",
        "The damage went past the fees. Card testing is bad for a gateway’s reputation and for its compliance programs, and with political donations it carries a legal risk of its own: **straw donors**.",
        "The only defense in place was blocking transactions from outside the United States. Attackers with automated systems and spoofed IP addresses went straight through it.",
      ],
    },
    decisions: [
      {
        title: "Build it, don’t buy it",
        principle: "The fix has to fit inside the margin it protects.",
        paragraphs: [
          "We were the low-cost provider for our customers. Every security service we could have engaged would have added **5 to 10 cents to each transaction**. When the company makes about 1% gross profit on a transaction, those margins cut deep.",
          "So I researched the fraud tools that were popular at the time, and designed our own.",
        ],
        temptation: {
          title: "Buy a fraud service",
          body: "Proven and quick to switch on, at 5 to 10 cents on every transaction.",
        },
        call: {
          title: "Design our own scoring service",
          body: "Built by my engineering teams, with no fee added to each donation.",
        },
      },
      {
        title: "Score every transaction",
        principle: "Decide how far to trust each payment, then act on the score.",
        paragraphs: [
          "We took our inspiration from Stripe and started grading the validity of every transaction. The signals included **how fast a payment was entered**, which separates a person from a machine, along with rate limits, device fingerprinting, the card type, the time of day, and how busy that customer’s page normally was. A payment on a page that had been quiet was rated riskier than one on a page that was fundraising normally.",
          "The amount was a signal too. Most donations are flat amounts, $5 or $10. A card tester is more likely to try **something like $10.23**, to look like a retail purchase, so we started limiting off-dollar donations.",
          "Each transaction got a score, and thresholds decided what happened next: **approved, sent to a queue for a platform admin to review, or rejected**.",
          "My engineering teams built it. The overall design, the metrics considered and the grading weights were mine.",
        ],
        temptation: {
          title: "Keep blocking by location",
          body: "Geo-blocking was already in place. Spoofed IP addresses made it useless against automated attacks.",
        },
        call: {
          title: "Grade each payment on several signals",
          body: "Three outcomes in place of two: approve, review by a person, or reject.",
        },
      },
      {
        title: "Make the attacks visible",
        principle: "You can’t stop what you can’t see.",
        paragraphs: [
          "Scoring alone wasn’t the fix. The first problem had been that we couldn’t see an attack at all, so **we built the dashboards, the review queue and the reporting** needed to find fraud quickly and act on it.",
          "An attack now showed up while it was happening, and a platform admin had one place to work through the payments that needed a person’s judgment.",
        ],
        temptation: {
          title: "Wait for customers to tell us",
          body: "That was how we had learned about the first attacks.",
        },
        call: {
          title: "Dashboards, a review queue and reporting",
          body: "So fraud is found quickly, and someone can act on it.",
        },
      },
      {
        title: "Hold the line on the platform",
        principle: "Shore up the platform before trying to grow on it.",
        paragraphs: [
          "The trade-off was false positives. A legitimate donation that wasn’t approved meant pushback from the customer, and however good the tool was, **it would never be perfect**. Customers still had to be able to take donations with low friction on every channel.",
          "There was internal pushback too. The work was taking extensive engineering time, and those were valuable engineering dollars going into shoring up the platform when they could have gone toward product development and new customers.",
          "My position was that we had to shore up the platform before we could expand our footprint in any meaningful way. It was not a comfortable position to hold: **every successful attack was a critique of the decision**.",
        ],
        temptation: {
          title: "Spend the engineering budget on new product",
          body: "New features and new customers were the other claim on the same engineering time.",
        },
        call: {
          title: "Fix the foundation first",
          body: "Keep the teams on the scoring service through about six months of iteration.",
        },
        chart: {
          title: "New card-testing attacks",
          rows: [
            { label: "At the height", value: "100%", width: 100 },
            { label: "By 2025", value: "1%", width: 1.5, result: true },
          ],
        },
      },
    ],
    results: [
      {
        heading: "What changed",
        paragraphs: [
          "The improvement came in steps, over about six months in the latter part of 2024. By 2025 we had largely stopped the problem: **new attacks were down 99%** against the height of the first one, and **chargebacks were down 32%**.",
        ],
      },
      {
        heading: "What lasted",
        paragraphs: [
          "It held up. At a certain point we were too hard a target, and the card testers moved on to softer ones. I’m sure it could have been circumvented, but these attackers are looking for easy targets.",
        ],
      },
      {
        heading: "What I’d do differently",
        paragraphs: [
          "I would have started training a machine learning model at the same time we were scoring transactions with deterministic rules. **Every decision made in the review queue could have improved the model**, and we could probably have relaxed the fixed rules in favor of something more adaptive.",
          "The prevalence of AI today would change that conversation altogether.",
        ],
      },
    ],
    featured: true,
  },
  {
    chapter: "pmb-companies",
    slug: "six-divisions",
    art: "six-divisions",
    title: "How I stood up six production divisions in six months",
    summary:
      "I started with a warehouse full of old stock and machinery of uncertain condition. Six months later it held six producing divisions, run by three people and AI agents.",
    teaser: "From a warehouse full of old stock to six producing divisions in six months, with three people and AI agents.",
    meta: {
      company: "PMB Companies · Manufacturing, brands and storefronts",
      role: "Chief of Staff",
      team: "Three people in the warehouse, with AI agents",
      when: "Apr – Oct 2026 · Central Texas",
    },
    stats: [
      { from: "0", to: "6", text: "production divisions stood up and producing" },
      { to: "6 months", text: "from a full warehouse to production" },
      { to: "~$350K", text: "of production equipment brought into service" },
      { to: "3 people", text: "on the floor, with AI agents doing the rest" },
    ],
    short: {
      context:
        "PMB is a portfolio of manufacturing, brand and storefront companies. My title was chief of staff; the job was **unblocking whatever stood between a product and a sale**.",
      problem:
        "The plan needed production the company controlled. What it had was **a warehouse filled to the rafters** with old stock and machinery of uncertain condition.",
      did: "I cleared and inventoried the floor, got the machines running, wrote the safety program, and brought six divisions online, with **AI agents doing the program writing and hundreds of small tasks**.",
      impact: "**Six divisions producing in six months**, about $350K of equipment in service, and four to six product launches in flight at any time.",
    },
    problem: {
      heading: "A warehouse full to the rafters",
      paragraphs: [
        "PMB is a portfolio of manufacturing, brand and storefront companies. My title was chief of staff. In practice the job was unblocking: standing up a digital storefront, writing the policy that let us manufacture in a compliant way, deciding what to do with existing stock, finding a vendor. I didn’t have a defined role, so **I kept finding problems to put myself into**.",
        "The owner’s thesis was to be a low-cost provider: find interesting niches, launch dozens or even hundreds of products as experiments, and double or triple down on what worked. That needs production you control and can change quickly.",
        "What I started with was **a warehouse filled to the rafters** with old stock, and machinery of uncertain condition that had been shipped in from Las Vegas.",
      ],
      costHeading: "What it cost",
      cost: [
        "Every week without production was cash going out with nothing to sell. That squeezes exactly what the plan depends on: the ability to make and advertise the next product.",
      ],
    },
    decisions: [
      {
        title: "Clear the floor before building on it",
        principle: "Know what you have before you decide what you need.",
        paragraphs: [
          "I spent weeks moving gear, organizing, taking inventory and deciding what to do with each thing. Stock was **sold, donated, or stored for later sale**.",
          "The machines got the same treatment. The owner largely decided what new equipment to buy; my part was assessing what we already had and making the call on each one: **repair it, replace it, or sell it**.",
        ],
        temptation: {
          title: "Work around the pile",
          body: "Start producing in whatever space was free, and sort out the rest later.",
        },
        call: {
          title: "Inventory everything and decide item by item",
          body: "Sell it, donate it, store it, or get it running.",
        },
      },
      {
        title: "Start with whatever can run",
        principle: "Bring a division online the day its machines are ready.",
        paragraphs: [
          "Once the floor was clear, I hired the people and contractors to get the machines running again. A lot of that was plain project management.",
          "**Print came first, because its machinery came online first.** Food followed, then customization, then metal.",
          "The six fall into three kinds of work. **Printed goods:** wide-format print. **Customized goods:** apparel customization, spin-cast metal and metal customization, and laser work on wood, using embroidery machines, lasers and a 3D printer. **Blended and packaged goods:** chemical repackaging and fragrance blending, soil amendments, and a food line that began with sourdough starter.",
          "Standing up a division meant the layout, the written programs, the machinery installed and maintained, and people hired or brought in as temporary workers when we needed them. Then the logistics: an order comes in, it gets manufactured, and it ships.",
          "The company’s way of working was to launch products as experiments, so **four to six launches were in flight at any time**, most on days of notice. Production had to be able to change direction quickly.",
        ],
        temptation: {
          title: "Wait until the whole floor is ready",
          body: "Hold production until every division could start together.",
        },
        call: {
          title: "Bring each division up as its machines came online",
          body: "Print first, then the others in the order the equipment allowed.",
        },
      },
      {
        title: "Write the safety program from the start",
        principle: "Compliance is cheaper before the audit than after it.",
        paragraphs: [
          "The business blends and repackages chemicals. I wrote the safety programs from scratch, across all of our facilities and production lines: hazard communication, lockout and tagout, emergency action plans, personal protective equipment and respiratory protection.",
          "There was pressure to skip it. The managing partner backed doing it early, so that **we wouldn’t be blindsided by an audit or a lawsuit later**. The program was adopted at every site.",
        ],
        temptation: {
          title: "Skip it until someone asks",
          body: "It produces nothing you can sell, and nobody was asking for it yet.",
        },
        call: {
          title: "Five programs, written before they were needed",
          body: "In place at every site from early on.",
        },
      },
      {
        title: "Run it with three people and AI agents",
        principle: "Use agents for the work a small team can’t staff.",
        paragraphs: [
          "The warehouse team was me and two employees: one on shipping and logistics, one on manufacturing product.",
          "I used AI and agents to do much of the program writing and **hundreds of small tasks**. There is no way we could have gotten any of it done without them.",
          "I also introduced agents to the other two, and they started using them in their own work: reporting progress to the owner and the managing partner, shipping statuses, and product ideation.",
        ],
        temptation: {
          title: "Hire to cover the gaps",
          body: "More people for the writing, the reporting and the coordination.",
        },
        call: {
          title: "Three people, with agents doing the rest",
          body: "And the other two using agents in their own work.",
        },
      },
    ],
    results: [
      {
        heading: "What changed",
        paragraphs: [
          "It took six months. The warehouse went from old stock and idle machinery to **six divisions that were producing**, with about $350K of production equipment in service and a safety program in place at every site.",
        ],
      },
      {
        heading: "What lasted",
        paragraphs: ["By the time I left, all six divisions were producing, and the two people I worked with were using AI agents in their own work."],
      },
      {
        heading: "What I’d do differently",
        paragraphs: [
          "I once ordered paper from a local supplier, assuming that shipping would cost more than picking it up. An online order would have been far cheaper, and the difference came straight out of that product’s margin. On a low-cost product line, **I price every input before I buy it**.",
        ],
      },
    ],
    featured: true,
  },
  {
    chapter: "mythener",
    slug: "ai-built-platform",
    art: "ai-platform",
    title: "How I built a publishing platform in ten weeks with AI coding agents",
    summary:
      "Mythener does the work of six separate writing tools. I specified it, designed it and ran the build on nights and weekends, and AI coding agents wrote the code: 1,087 merged pull requests in ten weeks.",
    teaser: "One platform in place of six tools, built on nights and weekends: one specification and 1,087 pull requests by AI coding agents.",
    meta: {
      company: "Mythener · Nights and weekends",
      role: "Co-founder: product, design and delivery",
      team: "AI coding agents working from my specification, with a small part from my co-founder",
      when: "Sep 2026 – present",
    },
    stats: [
      { from: "6", to: "1", text: "separate writing tools replaced by one platform" },
      { to: "10 weeks", text: "from the first commit to a live product with authors on it" },
      { to: "1,087", text: "pull requests merged, written by AI coding agents" },
      { to: `~${facts.mythener.tests}`, text: "automated tests every release has to pass" },
    ],
    short: {
      context:
        "I’m a series author. Years ago a failed hard drive took every manuscript and every note on the world I had built. Mythener is the platform I wanted then: **one place for a whole series**, from the first worldbuilding note to the printed book.",
      problem: "It does the work of **six separate tools**. That is a job for a funded engineering team, and I had nights, weekends and AI coding agents.",
      did: "I wrote the specification, **74 numbered requirements**, designed the product, and ran AI coding agents as the delivery team inside a release process they could not break.",
      impact: "A live platform with authors on it in ten weeks: **1,087 merged pull requests**, about 3,200 automated tests, and up to nine releases a day.",
    },
    problem: {
      heading: "A team’s worth of software, on nights and weekends",
      paragraphs: [
        "In 2019 and 2020 I published three books. Then a hardware fault corrupted my hard drive, and the repair shop wiped it completely: every manuscript, and every note on the world they were set in. **I lost the books and, worse, the world.**",
        "A series author carries that world in their head. Every character, rule and date has to stay true across books, and the tools for the job are six separate products that don’t talk to each other: one for worldbuilding, one for drafting, one for planning the series, one for checking the manuscript, one for beta readers, and one for typesetting the ebook and the paperback.",
        "Replacing all six with one platform is the kind of product a funded team spends a year on. I had **nights, weekends and AI coding agents** to do the engineering.",
        "Agents can write code faster than anyone can read it. The hard part is everything around the code: knowing what to build and in what order, and letting agents ship many times a day into a product that holds other people’s unpublished manuscripts, without one of those changes leaking a book or losing one.",
      ],
    },
    inside: {
      label: "The product",
      heading: "What’s inside",
      intro: "About 73,000 lines of application code, 122 database tables and 114 API routes, with no web framework underneath. Four parts of it are harder than they look.",
      items: [
        {
          figure: "22 → 0",
          name: "A book typesetter that runs in the browser",
          body: "Print pages are set with Knuth–Plass line breaking, the method behind TeX, with dictionary hyphenation, a baseline grid and levelled facing pages. On 2,400 test chapters, stranded first and last lines went from 22 to 0. A 400-page book sets in about a third of a second, and the PDF is checked against four printers’ rules before it leaves.",
        },
        {
          figure: "As of any chapter",
          name: "Facts that know when they are true",
          body: "A character’s rank, age or whereabouts is stored with the chapter it becomes true and the chapter it stops. The record is only ever added to, and what the author confirmed is kept apart from what the machine suggested, so a check can ask what was true just before any chapter, across the whole series.",
        },
        {
          figure: "159 → 5",
          name: "Grammar checking that never leaves the device",
          body: "Spelling and grammar run in the browser: a dictionary, a part-of-speech tagger built for the job, and a language model of about 14 MB that marks a fix and never rewrites. A red team of 765 passages cut false alarms from 159 to 5 while catches rose from 63 to 166. No customer writing was used to train it.",
        },
        {
          figure: "~50 tools",
          name: "A safe way in for an author’s own AI",
          body: "An author can connect their own AI assistant to their books through about fifty tools. Every edit it makes is saved as a labelled revision that can be undone one change at a time, and a save is refused if the text has changed underneath it.",
        },
      ],
    },
    decisions: [
      {
        title: "Write the whole specification first",
        principle: "Agents build what you can describe, so describe all of it.",
        paragraphs: [
          "Before any code, I wrote the product specification: **74 numbered requirements**, each with acceptance scenarios, in a plan ordered by what depends on what.",
          "That document is the product. The agents work from it, and a requirement is done when its scenarios pass, not when the code looks finished.",
        ],
        temptation: {
          title: "Start prompting and see what comes out",
          body: "It is the fastest way to a demo, and the slowest way to a product.",
        },
        call: {
          title: "Specify first",
          body: "74 requirements, each with a way to tell that it is done.",
        },
      },
      {
        title: "Run the agents like a delivery team",
        principle: "An agent is not a tool you prompt. It is a team you manage.",
        paragraphs: [
          "The work moves through a release train from staging to production: a pull request for every change, feature flags per environment, gates on every build, and a rollback that takes one command.",
          "That is what made the pace possible. At the busiest point in November the agents were shipping **up to nine releases a day**.",
        ],
        temptation: {
          title: "One long session, building as it goes",
          body: "No process, no history, and nothing to roll back to.",
        },
        call: {
          title: "A release train, with a pull request for every change",
          body: "Staging, flags, gates, and a rollback by version.",
        },
        chart: {
          title: "Merged pull requests",
          rows: [
            { label: "First four weeks", value: "524", width: 48.2 },
            { label: "Ten weeks", value: "1,087", width: 100, result: true },
          ],
        },
      },
      {
        title: "Let agents deploy. Never let them migrate.",
        principle: "Give standing permission for what can be undone, and none for what can’t.",
        paragraphs: [
          "Agents have standing permission to deploy a change that has passed its checks. They do not ask first, which is why the pace holds.",
          "They have no permission to change the database. **A database change needs a separately reviewed migration and a verified backup**, and the automated pipeline never runs a migration against production.",
        ],
        temptation: {
          title: "One rule for everything",
          body: "Approve every deploy by hand, or let the agents do both.",
        },
        call: {
          title: "Two rules, split by what is reversible",
          body: "Deploys are free to move. Migrations stop for a person and a backup.",
        },
      },
      {
        title: "Make the checks the reviewer",
        principle: "I can’t read a thousand pull requests. The checks can.",
        paragraphs: [
          "The first check on every change fails the build if it finds secrets, databases, manuscripts or rows of data in the source. **An author’s writing cannot ride along with a code change.**",
          `Every release then runs the whole suite, about ${facts.mythener.tests} tests. A changed test is run five times, under load, in time zones far apart, and then broken on purpose to prove it can fail. The release script refuses to run if the live version is not the one it expects.`,
        ],
        temptation: {
          title: "Review it all myself",
          body: "Which would have capped the build at the speed I can read.",
        },
        call: {
          title: "Checks that fail the build",
          body: "And tests that are proven able to fail.",
        },
      },
      {
        title: "Keep the design mine",
        principle: "Agents write the code. They don’t decide what the product is.",
        paragraphs: [
          "I set the design direction and wrote it down as a design system in code, with a test that rejects a colour typed in by hand, so a thousand changes by agents still look like one product.",
          "The hardest piece, the Delphi Engine that reviews a whole manuscript, I designed myself. It has its own case study.",
        ],
        temptation: {
          title: "Let the agents choose",
          body: "They will happily design every screen a different way.",
        },
        call: {
          title: "A design system the build enforces",
          body: "And the core engine designed by hand.",
        },
      },
    ],
    results: [
      {
        heading: "What I shipped",
        paragraphs: [
          "Ten weeks after the first commit, Mythener was live at mythener.com with **seven authors onboarded**. It covers eight stages of a book in one place: bringing a manuscript in, building the world, planning the series, writing, review, editing, beta and advance readers, and publishing a bookstore-ready ebook and a print-ready paperback.",
          "Behind it are **1,087 merged pull requests** and 3,131 commits, 524 of those pull requests in the first four weeks, with about 3,200 tests in 515 files and 151 public release notes. My co-founder, who I also build Zenblis with, contributed a small part of it; the rest came from the agents.",
          `The work has gone on since. As of ${facts.asOf} the count is **${facts.mythener.prs} merged pull requests**, about ${facts.mythener.tests} tests and ${facts.mythener.releaseNotes} release notes.`,
        ],
      },
      {
        heading: "What it gave back",
        paragraphs: [
          "I rebuilt the world I lost in Mythener, seven years after the drive was wiped. **The next book in the series was written and produced in it**, and is up for pre-order.",
        ],
      },
      {
        heading: "What it replaces",
        paragraphs: [
          "Bought separately, the six tools cost $664 in their first year. Mythener’s author plan is $270, and it does the one thing none of them can: **a change to the world reaches the plan, the draft and the review**.",
        ],
      },
      {
        heading: "What’s next",
        paragraphs: [
          "The platform has plans for a whole press as well as a single author. **I am in talks with publishers about bringing all of their authors onto it at once.**",
        ],
      },
      {
        heading: "What it still can’t do",
        paragraphs: [
          "Rolling back restores a version of the application. It does not reverse a database change, which is exactly why migrations stop for a person.",
        ],
      },
    ],
    featured: true,
    draft: true,
  },
  {
    chapter: "mythener",
    slug: "delphi-engine",
    title: "How I designed an engine that reviews a whole novel against its own world",
    summary:
      "The Delphi Engine reads an entire manuscript and checks it against the author’s own lore, voices and timeline: 12 reviews, 145 checks, one grade. The hard part was making it something an author can trust.",
    teaser: "A review of a whole novel against its own world: 12 reviews, 145 checks, and a design that would sooner miss a problem than invent one.",
    meta: {
      company: "Mythener · Nights and weekends",
      role: "Co-founder, designer of the engine",
      team: "Me and AI coding agents",
      when: "Oct 2026 – present",
    },
    stats: [
      { to: "145", text: "checks across 12 reviews of every manuscript" },
      { to: "52", text: "of them rules that need no AI model at all" },
      { from: "91", to: "51", text: "findings on the same book, with the false ones removed" },
      { from: "7", to: "0", text: "false alarms on 73 clean passages" },
    ],
    short: {
      context:
        "A series runs to hundreds of thousands of words. No author, and few editors, can hold every character, rule and date across all of it. **The Delphi Engine does.**",
      problem: "A language model will read a novel and **confidently report problems that aren’t there**. A review an author can’t trust is worse than no review.",
      did: "I designed a system where language models raise findings, and **code and a second model check them**, with the author as the final authority.",
      impact: "12 reviews and 145 checks on every manuscript. On the same book, findings fell **from 91 to 51** as false ones were removed, and false alarms on clean passages went from 7 to 0.",
    },
    problem: {
      heading: "Reading a whole book is easy. Being right about it is hard.",
      paragraphs: [
        "Delphi runs 12 reviews and 145 checks on a manuscript, against the author’s own lore, voices and timeline. The author gets one grade, each review scored from weakest to strongest, and **every slip pinned to its passage**. It recommends, and the author decides what changes.",
        "I designed it myself. It chains three things: search by meaning across the manuscript and the story’s world, analysis by a language model, and a separate decision model that gates what the author sees.",
        "The reason for that design is that a language model, left alone, cannot be trusted with this. The first scan of a real book found nothing, because every chapter had been refused before it was read, and the page still said “Nothing to fix”. The first full scan kept ten findings where my own review had found none justified. Several claimed something was missing that the previous chapter had already established.",
        "An author can’t tell either failure from a real result. **One of them, once, and they stop trusting the tool.**",
      ],
    },
    diagram: "mythener",
    inside: {
      label: "The method",
      heading: "Kept or thrown out on a measurement",
      intro: "Nothing went into the engine on an impression. Each change was tested on a polished book against a rough draft, on clean passages, and on errors planted by code, and the ones that failed are written down beside the ones that worked.",
      items: [
        {
          figure: "10 → 41",
          name: "Contract cases passing",
          body: "A fixed set of 41 cases the engine must get right. The first version passed 10 of them. The current one passes all 41, and the set runs without calling a model, so a change that breaks one is caught before release.",
        },
        {
          figure: "0 of 4",
          name: "A general read misses planted errors",
          body: "Errors were written into a manuscript by code. A general review found none of four. A reading aimed at one kind of error found four, then six, of ten. So the engine runs many narrow reads, not one broad one.",
        },
        {
          figure: "Rejected",
          name: "Ideas that measured badly",
          body: "Search by meaning as the way to find a finding’s evidence: right 21 to 30% of the time. A single reader score for a chapter: it separated nothing, so it isn’t counted. Making the model more deterministic: it did not make two runs agree.",
        },
        {
          figure: "~85%",
          name: "Work reused on a second scan",
          body: "Every step is keyed to the exact text it read. When an author rescans after an edit, about 85% of the first scan’s work is reused, and only what changed is read again.",
        },
      ],
    },
    decisions: [
      {
        title: "Show what was set aside",
        principle: "A scan with a step missing is paused. It is never shown as clean.",
        paragraphs: [
          "Earlier versions dropped findings silently at every stage. Now a finding that is rejected **stays visible, with the reason**, and a scan that could not finish a step says so.",
        ],
        temptation: {
          title: "Show only what survived",
          body: "A shorter, tidier report.",
        },
        call: {
          title: "Keep the rejects on the page",
          body: "With the reason each one was set aside.",
        },
      },
      {
        title: "Code before model",
        principle: "Where a rule can do the job, use the rule.",
        paragraphs: [
          "A rule finds every instance, gives the same answer every time, costs nothing to run and can be measured. **52 of the checks are rules that need no model at all.**",
          "The model never does arithmetic. When a pattern runs across the whole book, code counts it and code decides. Told only the numbers, a model called a polished book “too clean” as readily as it faulted a rough one.",
        ],
        temptation: {
          title: "Ask the model everything",
          body: "One prompt is quicker to build than fifty-two rules.",
        },
        call: {
          title: "Rules first, the model for judgment",
          body: "Counting and deciding stay in code.",
        },
      },
      {
        title: "A claim that something is missing has to survive a search",
        principle: "Before telling an author something isn’t there, look for it.",
        paragraphs: [
          "When a review claims the book never established something, the engine searches the rest of the book for it and then reads the passage again.",
          "I tested search by meaning for two jobs and kept it for only one. For finding the passage that answers a claim, it ranked the right one first or second in five cases out of six. For locating evidence inside a chapter it was **right 21 to 30% of the time, against 85% for a model given the whole chapter**, so I rejected it there.",
        ],
        temptation: {
          title: "Use the clever search everywhere",
          body: "It worked well for one job.",
        },
        call: {
          title: "Measure it per job, keep it for one",
          body: "It stays where it won and was removed where it lost.",
        },
        chart: {
          title: "Finding the evidence inside a chapter",
          rows: [
            { label: "Search by meaning", value: "21–30%", width: 30 },
            { label: "Whole chapter read", value: "85%", width: 85, result: true },
          ],
        },
      },
      {
        title: "The author is the authority",
        principle: "A guess never switches anything on.",
        paragraphs: [
          "The author states the genre; the engine does not infer it. Where the text is ambiguous, that is put to the author as a decision, never quietly passed as fine.",
          "An author’s answers carry over to the next scan. **Nothing an author writes is used to train an AI model.**",
        ],
        temptation: {
          title: "Infer it and move on",
          body: "Fewer questions for the author to answer.",
        },
        call: {
          title: "Ask, and remember the answer",
          body: "It recommends; the author decides.",
        },
      },
      {
        title: "Prefer a miss to a false alarm",
        principle: "A missed finding on a rough book is cheaper than a false major finding on a good one.",
        paragraphs: [
          "I choose the models by running them against each other on the product’s own prompts, scored on how often they quote the text exactly and how often they fail, not on reputation.",
          "When the host retired the fast reading model in November, I compared eight configurations the same day on 62 passages from two books. The winner quoted the text exactly 94 to 96% of the time. The check that decides whether a slip is real moved to the stronger model, and **false alarms on 73 clean passages fell from 7 to 0**, with planted errors still caught.",
        ],
        temptation: {
          title: "Pick the model with the best reputation",
          body: "And catch as much as possible.",
        },
        call: {
          title: "Test on our own prompts, and tune for trust",
          body: "Fewer findings, each one worth an author’s attention.",
        },
        chart: {
          title: "False alarms on 73 clean passages",
          rows: [
            { label: "Before", value: "7", width: 100 },
            { label: "After", value: "0", width: 0, result: true },
          ],
        },
      },
    ],
    results: [
      {
        heading: "What it does now",
        paragraphs: [
          "The engine runs **12 reviews and 145 checks** on a manuscript and returns one grade, with every finding tied to the passage it came from. On the same book, a paired run took active findings **from 91 to 51** as the false ones were removed.",
          "It can tell a draft from a finished book: a test of reader attention flagged 42 to 50 of 75 sections in a rough draft, and 6 to 10 in two polished ones.",
        ],
      },
      {
        heading: "Still improving",
        paragraphs: [
          "It has had more than 170 changes in its first seven weeks, and I am still iterating on it. In November alone the reading model was replaced, the decision model moved, and learning across a whole series shipped.",
          "It is calibrated so far on a small number of books in one genre, and widening that is the next piece of work.",
        ],
      },
    ],
    draft: true,
  },
  {
    chapter: "zenblis",
    slug: "agent-team",
    title: "How I wrote the rules for a go-to-market team of AI agents",
    summary:
      "I ran Zenblis’s research, content and social work on a team of AI agents, then wrote the 33 sections of rules they work under. That summer the site went from no traffic to 7,400 visitors, and the research log shows the rules stopping three wrong claims before they were published.",
    teaser: "A team of AI agents under 33 sections of written rules, starting with a spending limit of $0, and a research log that stopped three wrong claims before publication.",
    meta: {
      company: "Zenblis · Nights and weekends",
      role: "Co-founder, go-to-market",
      team: "Me and a team of AI agents",
      when: "2026",
    },
    stats: [
      { from: "0", to: "7.4K", text: "visitors to the site in 2026, starting in July" },
      { to: "3", text: "wrong or unsupported claims stopped before publication" },
      { to: "33", text: "sections of written rules the agents work under" },
      { to: "$0", text: "that an agent can authorize spending" },
    ],
    short: {
      context: "Zenblis is a senior care marketplace I co-founded. My co-founder leads the engineering; I run design, brand and go-to-market, and about a quarter of the commits in the codebase are mine.",
      problem: "I had been running the agents hands-on since July. It was working, and **I had become the person coordinating every one of them**.",
      did: "In September I wrote down the operating rules: what agents do alone, **what stops for a person**, how a new situation becomes precedent, and who checks whose work.",
      impact: "The site went from no traffic to **7,400 visitors** in 2026, and the research log shows the rules **stopping three wrong or unsupported claims** before they were published.",
    },
    problem: {
      heading: "It worked, and it needed me at every step",
      paragraphs: [
        "I started running Zenblis’s go-to-market on AI agents in July, and I ran it hands-on: directing each agent, checking the work, deciding what happened next. Traffic climbed, so it was working. **It was also taking all of my attention.**",
        "That is the trap. An agent that asks before every action saves no time. An agent that never asks will eventually publish something wrong, spend money, or answer a question it had no business answering.",
        "In September I wrote the rules down, so that I would not have to coordinate individual agents myself and so that **my attention is kept for judgment, new situations, strategy, relationships and exceptions**.",
        "This is senior care. Families use the site to make a serious decision, so a confident mistake has a cost that traffic doesn’t pay back.",
      ],
    },
    diagram: "zenblis",
    inside: {
      label: "The rules",
      heading: "What the rules are made of",
      intro: "The document works as a system, not a list of instructions. Four parts of it do most of the work.",
      items: [
        {
          figure: "6 levels",
          name: "An order of precedence",
          body: "When two instructions conflict, a six-level ladder says which one wins. An agent never has to guess whether a workflow outranks a brand rule, or a rule outranks a request.",
        },
        {
          figure: "Expires",
          name: "Research that goes stale on purpose",
          body: "Every research record keeps one ID for its whole life, ties each claim to its source with a confidence, and carries an expiry date. When it expires, the content that depends on it is flagged. “Insufficient evidence” is an allowed answer.",
        },
        {
          figure: "Check first",
          name: "A failed action is checked before it is retried",
          body: "An agent that sees a failure first checks whether the action actually went through, then retries once, then records it and raises it. That is what stops the same email or post going out twice.",
        },
        {
          figure: "Versioned",
          name: "Rules the agents can’t rewrite",
          body: "An agent can propose a change to the rules and cannot make one. Each change records the evidence for it and the condition under which it would be rolled back.",
        },
      ],
    },
    decisions: [
      {
        title: "Operators, not assistants",
        principle: "The skill is recognizing when a decision actually needs me.",
        paragraphs: [
          "The agents work on an exception basis. They act within the rules and bring me only what the rules reserve: spending, contracts, pricing, strategy, partnerships, anything confidential, deleting production data, responses to accusations or legal threats or the press, anything new, and changes to the rules themselves.",
        ],
        temptation: {
          title: "Approve every action",
          body: "Safe, and no faster than doing it myself.",
        },
        call: {
          title: "Act alone inside the rules",
          body: "Stop only for the decisions that are reserved for a person.",
        },
      },
      {
        title: "A spending limit of $0",
        principle: "An agent may recommend an expense. It may not authorize one.",
        paragraphs: [
          "There is no small budget an agent can use at its discretion. **Every dollar is a person’s decision.** It removes a whole class of mistake and costs almost nothing in speed.",
        ],
        temptation: {
          title: "Give each agent a small budget",
          body: "So that small purchases don’t wait on me.",
        },
        call: {
          title: "$0, with no exceptions",
          body: "They recommend. A person decides.",
        },
      },
      {
        title: "A new situation escalates once",
        principle: "Then it becomes precedent.",
        paragraphs: [
          "Under the rules, an agent that meets something they don’t cover escalates it with the facts, the options, the risks and a recommendation. The answer is recorded as precedent, and the next agent to meet the same situation follows it.",
          "The aim is for the team to become **less dependent on me over time**, not more.",
        ],
        temptation: {
          title: "Answer each case as it comes",
          body: "Quick today, and the same question again next week.",
        },
        call: {
          title: "Decide once and write it down",
          body: "Each escalation adds to what the agents can do alone.",
        },
      },
      {
        title: "No agent checks its own homework",
        principle: "Whoever did the work is not the one who approves it.",
        paragraphs: [
          "Agents can propose changes to the rules. The chief-of-staff agent reviews them, and every change is versioned with the condition under which it would be rolled back.",
          "Work moves through separate states, planned, ready, scheduled and published, so that one failure doesn’t stop the rest and it is always clear how far a piece of work has got.",
        ],
        temptation: {
          title: "Let each agent sign off its own work",
          body: "Fewer handoffs.",
        },
        call: {
          title: "Separate doing from approving",
          body: "And version every change to the rules.",
        },
      },
      {
        title: "Accuracy over traffic",
        principle: "Unknown information stays unknown until it is verified.",
        paragraphs: [
          "Government and original sources outrank secondary ones. Every research record carries its primary sources and an expiry date.",
          "The log shows the rule working. **A wrong claim about how often facilities are inspected was corrected before publication.** A national price estimate was removed because the sources disagreed. A claim was left out when its primary source could not be reached.",
        ],
        temptation: {
          title: "Publish more, faster",
          body: "Volume is what brings traffic.",
        },
        call: {
          title: "Leave it out until it is verified",
          body: "Traffic does not justify slop.",
        },
      },
    ],
    results: [
      {
        heading: "What it produced",
        paragraphs: [
          "The site had no traffic before July. By the end of November it had been visited by about **7,400 people**, with the sharp rises coming in July and August, while I was running the agents hands-on.",
          "Under the written rules, the tracked pipeline published four articles end to end against five research records, each with its primary sources and an expiry date. **The log shows three claims stopped before publication**: one corrected, one removed because the sources disagreed, and one left out because its source could not be reached.",
        ],
      },
      {
        heading: "What I did by hand",
        paragraphs: [
          "**The first three customers came through me directly**, by selling, not through the agents.",
          "I also write code on Zenblis: about a quarter of the commits are mine. Reviewing how the site builds its structured data, I found a stored cross-site scripting flaw, where content from the content system could break out of its script tag. **I fixed it, tightened the validation and sanitising across the content blocks, and wrote up the review for my co-founder.**",
        ],
      },
      {
        heading: "Where it stands",
        paragraphs: [
          "I wrote the rules to take myself out of the day-to-day. The pipeline ran under them for about five weeks and is not running at the moment, and traffic has settled at a much lower level since it stopped.",
          "So the parts about accuracy are proven by the log, and the parts about escalation and precedent are designed more than they are tested. The rules are still at version 1.0, and spreadsheets are the system of record, which is a stopgap.",
        ],
      },
    ],
    draft: true,
  },
  {
    chapter: "rallypay",
    slug: "support-at-scale",
    art: "support-at-scale",
    title: "How I raised same-day ticket resolution from 3.4% to 44% while volume grew 400%",
    summary: "Same-day support ticket resolution went from 3.4% to 44% while inbound volume grew 400%.",
    teaser: "Same-day resolution from 3.4% to 44%, while inbound volume grew 400%.",
    meta: { company: "RallyPay · Payments infrastructure", role: "Director of Operations", when: "May 2020 – Aug 2021" },
    stats: [
      { from: "3.4%", to: "44%", text: "of tickets resolved the same day" },
      { to: "+400%", text: "inbound volume over the same period" },
    ],
    decisions: [],
    draft: true,
  },
  {
    chapter: "marine-corps",
    slug: "purchasing-turnaround",
    art: "purchasing-turnaround",
    title: "How I cut international purchasing turnaround from 90 days to 7",
    summary: "I streamlined international purchasing and reduced asset turnaround from 90 days to 7.",
    teaser: "International purchasing turnaround from 90 days to 7.",
    meta: { company: "United States Marine Corps · Aviation logistics", role: "Production Manager", when: "Jan 2013 – Jan 2015" },
    stats: [{ from: "90", to: "7 days", text: "international purchasing turnaround" }],
    decisions: [],
    draft: true,
  },
];

export const studiesFor = (chapter: string) => caseStudies.filter((s) => s.chapter === chapter);
export const studyHref = (s: CaseStudy) => `/work/${s.chapter}/${s.slug}/`;
