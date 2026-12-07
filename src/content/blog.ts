/**
 * Essays. Each section is a heading and its paragraphs; a paragraph may carry
 * links written as [text](https://…), which the page renders as anchors.
 * Edit the words here; app/blog renders them.
 */

import type { SchematicId } from "@/components/Schematic";

export type Essay = {
  /** The line schematic that stands for the essay on cards (components/Schematic). */
  art?: SchematicId;
  /** A short looping film for the essay's own header panel, in place of the schematic there: an MP4 and its still (paths under /public). Cards still show `art`. */
  video?: { src: string; poster: string; label: string };
  slug: string;
  title: string;
  subtitle: string;
  /** ISO date, shown on the page and used for search engines. */
  published: string;
  /** Under 155 characters. */
  description: string;
  /**
   * 5:2 header image (path under /public). When the title is part of the
   * artwork, set `titled`: the page then leads with the image and keeps the
   * typed title for phones, where the lettering in the image is too small.
   */
  cover: { src: string; alt: string; width: number; height: number; titled?: boolean };
  /** The 1200 by 630 card for social previews: the essay's schematic beside its title (scripts/og-schematic.py). */
  ogImage: string;
  ogAlt?: string;
  /**
   * A section with an empty heading opens the essay without one and stays out of the contents list. A paragraph
   * that starts with "### " is a subheading inside its section, and one that starts with "#1 " (any number) is
   * one of a numbered run: the page sets the number beside it.
   * A section may carry figures, each placed after the paragraph at index `after`. */
  sections: { heading: string; paragraphs: string[]; figures?: { id: FigureId; after: number }[] }[];
};

/** The graphics an essay can place between paragraphs (components/essay/Figures). */
export type FigureId = "door" | "playbook" | "cheats" | "growth" | "filter" | "distance" | "wall" | "verify" | "principles" | "poison" | "coup" | "checking" | "hawk" | "openshare" | "cves" | "warnings" | "climb" | "glass" | "harvest" | "gygesline" | "control" | "returns" | "stockact" | "bills" | "publicity" | "watchers" | "amnesty" | "forgery" | "portals" | "trust";

export const essays: Essay[] = [
  {
    slug: "ring-of-gyges-reversed",
    art: "ring-of-gyges",
    video: {
      src: "/media/blog/ring-of-gyges-reversed.mp4",
      poster: "/media/blog/ring-of-gyges-reversed-still.jpg",
      label: "A line schematic: a ring hovers above a plinth, turns to face the viewer, its amber stone sinks to the centre, and it opens into a single watching eye.",
    },
    title: "The Ring of Gyges, Reversed",
    subtitle: "Life after privacy",
    published: "2026-12-07",
    description:
      "AI may soon unseal every digital secret, past and present. Plato’s Ring of Gyges, reversed: what happens to power when everyone can see.",
    cover: {
      src: "/media/blog/ring-of-gyges-reversed-card.png",
      alt: "A line schematic of a ring hovering above a plinth, opened into a single watching eye, beside the title: The Ring of Gyges, Reversed.",
      width: 1200,
      height: 630,
    },
    ogImage: "/media/blog/ring-of-gyges-reversed-card.png",
    ogAlt: "A line schematic of a ring hovering above a plinth, opened into a single watching eye, beside the title: The Ring of Gyges, Reversed, life after privacy.",
    sections: [
      {
        heading: "",
        figures: [{ id: "warnings", after: 0 }, { id: "climb", after: 2 }, { id: "harvest", after: 3 }],
        paragraphs: [
          "The government and our tech priesthood have [warned the public](https://aljazeera.com/economy/2026/12/3/tech-giants-urge-shift-to-post-quantum-encryption-after-us-govt-warning) to switch to a {{post-quantum}} or post-AI level of security.",
          "The switch presupposes that we’ll be able to defend ourselves in this Brave New World. But what if we can’t? **What if we actually need to be prepared for a post-privacy world** wherein no digital secret going forward or looking backward can be obscured?",
          "There’s reason to believe that these encryption changes are merely delaying the inevitable. In the last few weeks, AI labs have knocked down math problems that stood for decades. Scott Aaronson, one of the most respected computer scientists alive and not a man prone to hype, [titled his blog post about it](https://scottaaronson.blog/?p=10379) “HOLY SHIT” (four times). He now thinks AI is climbing the mountain toward {{P≠NP|p vs np}}, the biggest open question in computer science (for my fellow non-mathematicians: it asks whether every problem whose answer is easy to check is also easy to solve). And he’s **“virtually certain” the labs are sitting on unpublished results** that affect the cryptography we use every day.",
          "Of course, there’s value in delaying the inevitable, but we need to prepare for the world of radical transparency. **These changes don’t just affect our future, they affect our past.**",
          "As always in my series of essays, let’s look to history to explain the future.",
        ],
      },
      {
        heading: "The Ring of Gyges, reversed",
        figures: [{ id: "gygesline", after: 1 }, { id: "control", after: 4 }],
        paragraphs: [
          "In Plato’s Republic II, {{Glaucon}} introduces the story of Gyges, a shepherd who finds a golden ring that turns him invisible (yes, that golden ring, my LOTR nerds).",
          "While invisible, Gyges seduces the queen, kills the king, and seizes the throne. Glaucon posits that anyone, just or unjust, would do the same thing with the ring. The ring is an inherent temptation that no normal person can resist. **People behave righteously because they’re seen.** They’re held accountable for their visible actions. Conversely, justice is merely fear of getting caught.",
          "Socrates, who frequently explores virtue (check [Who Holds the Rope](https://derekbelfield.com/blog/who-holds-the-rope/) for more Socrates), argues that justice is a health of the soul, worth having in and of itself, ring or no ring.",
          "Our advances in math and cryptography mean **the ring of Gyges is about to get ripped away suddenly and violently for everyone, all at once.** Everyone will have their privacy snatched away, including everything they did while they thought they were invisible.",
          "Granted, this won’t bother most people. In the world of {{Flock cameras}}, cheap facial recognition, self-driving cars, and NSA algorithms (check ‘The Mirror’ for a fun rabbit hole), many would assume they already have no privacy and they’re probably right. Most people don’t live scandalous enough lives that stripping away the little privacy left is worth much.",
          "No, the ones who should be worried are **the people who donned the ring and used it to accrue power and wealth**—our politicians, our elites, every NGO slush fund. I shouldn’t have to say that of course there are good people in power and I don’t mean they’re all bad. This warning is only for the ones that wore the ring and seized the throne.",
          "Going forward, I don’t think radical transparency will make our political and elite class more virtuous, but **it will make corruption, or the appearance of corruption, more expensive.** Imagine a world where a politician does a bit of insider trading, and some watchdog group’s automated process pings their constituency with information of their trade and how the politician or their family stands to benefit.",
        ],
      },
      {
        heading: "Politics with nowhere to hide",
        figures: [{ id: "returns", after: 0 }, { id: "stockact", after: 1 }, { id: "bills", after: 2 }, { id: "publicity", after: 7 }, { id: "watchers", after: 10 }, { id: "glass", after: 11 }],
        paragraphs: [
          "Take the previous example a step further. Theoretically, the political elite have had to disclose their stock trades since the {{STOCK Act}} passed in 2012. There are whole platforms created around tracking congressional stock trades for your own portfolio (Nancy Pelosi is evidently a better investor than the late great Warren Buffett).",
          "Yet, the disclosures land weeks late, and [the fine for missing the deadline](https://cbsaustin.com/news/connect-to-congress/lawmakers-try-to-find-consensus-in-push-to-ban-congressional-stock-trading) is small enough that it isn’t a true incentive for transparency. Every few years (on both sides of the political spectrum), a new crop of legislators proposes banning the political class from trading individual stocks, and every few years the bill quietly dies, while the loudest critics of Pelosi’s trades post market-beating returns of their own ([looking at you, Dan Crenshaw](https://www.newsweek.com/dan-crenshaw-slams-congressional-stock-trading-ban-1992404)).",
          "**In a post-privacy world the debate becomes academic.** Every insider trade and “spontaneous” tip becomes immediately discoverable by the electorate.",
          "Imagine a world where the bribes, side deals, and quiet patronage for a donor’s nephew or pet project become just as visible. Corruption depends on records staying sealed or at least quiet enough to survive the 24-hour news cycle before the public’s attention is captured by some other new scandal or crisis. If AI takes away the ring of invisibility, **the calculations made by those in power must change.** Sure, they may still profit in the short term, but their long-term horizon gets much closer.",
          "Hopefully, our journalism transforms too. Today, a reporter has to spend an inordinate amount of time researching connections and conducting interviews to get to a story. Usually, they just default to whichever partisan point they want to make and focus their attention there.",
          "In a world dominated by radical transparency, anyone with the right tool can scan a candidate’s full record in the middle of a campaign rally. With AI, those tools get easier and cheaper to build. Journalism returns to its roots. Instead of being an Ivy League-infected institution, it goes back to citizen journalists pounding shoe leather to get the hottest scoop because everything else is already identified, analyzed, and available to anyone with an internet connection.",
          "Maybe **the professional journalist class will transition from people who find things to report to the people who verify and contextualize them** for viewers/readers who lead lives too busy to do it themselves. That is an important job when forged documents and information flood in faster than any single person has time to read them (again, thanks to AI).",
          "Immanuel Kant saw this coming in 1795 (a nod to you philosophy majors out there). In Perpetual Peace he argued that **any action affecting other people is unjust if it can’t survive being made public.** Until now, that take was positioned merely as a thought experiment. A post-privacy political and social landscape enforces it automatically.",
          "Now, the uncomfortable part. If you’re a politician who wore the ring, **the strategic move is to resign on your own terms**, before someone with a Claude subscription decides when your secrets come out. Worse, an AI lab could start deciding themselves when these details filter into the public consciousness. At that point, the constituency decides. It would be better to resign unscathed than hold tight to power until AI rips it away.",
          "Unfortunately, there’s a version of this that goes badly. We merely need to look toward our primary geopolitical adversary to see how. Technically, China isn’t a society without privacy. It’s a society where the state sees its citizens in granular detail, but the Chinese Communist Party is a black box to the citizenry. For those keeping track of the philosophy references dropped in this essay, that’s Bentham’s {{Panopticon}} in a nutshell. The CCP is the one guard watching every cell while remaining blanketed in darkness.",
          "Further, we can’t prove that the U.S. operates in the same manner, but a society dominated by Flock cameras, the NSA and the {{PATRIOT Act}}, and social media platforms that siphon up personal data for sale, may lead a reasoned person to believe that we’ve already quietly lost our collective privacy.",
          "The choice in front of the American public isn’t privacy or no privacy. No, we’re already sitting in the interrogation room. **The choice is whether there’s one-way glass, or a window that allows us to see who’s actually in power.**",
          "But back to Glaucon. Will radical transparency make politicians good? No, I think anyone drawn to the profession is either a masochist or a sociopath, but I do think it will force political actors to behave in a moral, virtuous way. For the sake of our republic, I hope that’s enough.",
        ],
      },
      {
        heading: "Paths forward",
        figures: [{ id: "amnesty", after: 2 }, { id: "forgery", after: 4 }, { id: "portals", after: 5 }],
        paragraphs: [
          "So what do we actually do about it? Here’s where I’ll lose many of the AI doomers. **Regulation and big government won’t save us.** The doomers constantly overestimate their ability to pace the frontier. AI has too many {{dual-use}} capabilities to shut down progress. If you ban the research here, it’ll just move to Beijing, Moscow or a basement with a {{black hat}} who wants to burn the world down. There, the people decrypting our secrets have every incentive to release them at the worst possible moment (merely look to the wave of sextortion cooking GenZ). Unfortunately, you can’t close the mathematical Pandora’s box.",
          "#1 **First, publish before it leaks.** If every trade, meeting and lobbyist phone call is coming out anyway, Congress should post them in real time instead of filing STOCK Act disclosures weeks late that nobody reads. With AI becoming so prevalent, there’s really no excuse not to. A simple Grok bot routine or Claude trigger could make this seamless. A leak can’t hurt a political representative if there’s nothing left to reveal.",
          "#2 **Second, open a resignation window.** South Africa traded amnesty for full disclosure after apartheid (I acknowledge that South Africa today isn’t exactly a model of fundamental human rights). We could do a lighter version. If a politician comes clean within a set period they can walk away with their pension and some of their dignity. If they do what we all expect them to (wait it out and hold tight to power) they’ll be taking their chances with whoever holds the {{kompromat}}.",
          "#3 **Third (and where I support legislation), rules for the AI labs.** If Anthropic, OpenAI, or Google (or the NSA, or a rival nation) cracks our digital security first, they shouldn’t get to drip out our elites’ secrets one news cycle at a time (they may be the worst/best we have to offer, but they’re our worst/best). That isn’t radical transparency. That’s leverage at best or treason at worst. Decrypted material about public officials should come out through one public process. Preferably, all at once (I also grant that we can’t control rival nations or independent hacker groups). Legislation should be aimed at things we can actually enforce.",
          "#4 **Fourth, and the various labs are making strides in this area, we need to prove what’s real.** Soon forged documents and images will flood into the public consciousness next to real ones. They will look entirely believable even to a savvy digital native (not to mention boomers already getting fooled by the AI-generated content flooding the likes of Facebook and LinkedIn). Every official record, vote, livestreamed speech and public statement needs a post-quantum signature that can be audited by the public. Otherwise calling everything a deepfake becomes the alibi for bad behavior.",
          "#5 **Fifth, make the one-way glass two-way.** If your local government can run your plate through a Flock camera, you should be able to see why they did so. I’ll take the hated middle position where I think Flock cameras are a net positive. It not only helps solve serious crimes, it also acts as a deterrent (a topic for a different article). That said, it needs the same level of transparency that’s forced on the American public—that’s the difference between a Panopticon and a window.",
          "#6 **Finally, we have to get better at forgiving.** You hear it all the time from public influencers and it makes you wonder what skeletons are hiding in their closets. However, the Judeo-Christian worldview seems unusually applicable in the post-privacy, AI era. Forgiveness is the only thing that frees us from our past and allows us to make rational decisions about the future. We’re crashing headlong into a society that never forgets. One where we’ll all be answerable forever for who we were at nineteen (I don’t want my Marine Corps group chats read aloud on cable news—I was, and in many ways still am, an idiot). We need to judge our fellow humans by the totality of the circumstances, not the worst text someone sent a decade ago. Otherwise post-privacy turns into a {{struggle session}}, and as we’ve seen in recent years, the only people left willing to run for office are the ones who don’t care what the public thinks of them.",
        ],
      },
      {
        heading: "Life after privacy",
        figures: [{ id: "trust", after: 1 }],
        paragraphs: [
          "The point of this essay is to hint at a more positive future. Plato gave us the ring of Gyges about 2,400 years ago. Since then, we’ve operated under a system wondering and coming up with conspiracy theories about what powerful people do when no one can see them. Despite the anti-AI rhetoric, **we’re about to find out what society does when everything is revealed.**",
          "My point for those arguing for privacy is that your privacy was already taken away. It was stolen by governments, legislation, tech companies, and big data. It was chipped away in spurts and starts until there was only the appearance of privacy—a modicum of modesty. This is finally the chance we get to turn it back around on our elites and yet you’ll still decry the result and pine for a world that doesn’t actually exist.",
          "If we can get this right, **“losing” our privacy could be the best thing to happen to American politics in a century.**",
          "Privacy was never a wall, an encryption standard, or an offshore bank account. It was Gyges’ ring and we’re about to see what happens when it’s forcibly taken off.",
        ],
      },
    ],
  },
  {
    slug: "who-holds-the-rope",
    art: "who-holds-the-rope",
    title: "Who Holds the Rope",
    subtitle: "The Meno problem and AI governance",
    published: "2026-12-02",
    description:
      "AI now finds the answers and checks its own proofs. Plato’s Meno, a silent coup, and four ways to put many hands on the rope.",
    cover: {
      src: "/media/blog/who-holds-the-rope-card.png",
      alt: "A line drawing after Leonardo’s Vitruvian Man, a standing figure in a circle and a square with a ribbed wing strapped along each outstretched arm, beside the title: Who Holds the Rope.",
      width: 1200,
      height: 630,
    },
    ogImage: "/media/blog/who-holds-the-rope-card.png",
    ogAlt: "A line drawing after Leonardo’s Vitruvian Man, a standing figure in a circle and a square with a ribbed wing strapped along each outstretched arm, beside the title: Who Holds the Rope, the Meno problem and AI governance.",
    sections: [
      {
        heading: "",
        figures: [{ id: "checking", after: 4 }],
        paragraphs: [
          "On November 30, after a bevy of rumors on X, Anthropic dropped [four papers](https://www.usnews.com/news/technology/articles/2026-11-30/anthropic-says-it-found-a-theoretical-way-to-crack-encryption-that-protects-the-internet) describing **a new theoretical attack** on the math behind two of the US government’s {{post-quantum}} encryption standards—the very systems that feel like they were just released to survive the quantum computers that [Google warned everyone about in March](https://www.theblock.co/news/regulation/2026-03-31-google-quantum-computing-earlier-395814). It’s only the latest in a rapid release of AI-driven cryptography results this year.",
          "Anthropic’s internal Claude models found the attack, and the proofs—all 500-plus pages of them—were written by AI. Notably, **the proofs weren’t checked line by line by a human researcher**. They were checked by [Lean](https://lean-lang.org), a {{proof assistant}} that verifies each step.",
          "Earlier in July, it took Anthropic 60 hours and approximately $100k worth of {{compute}} to discover the [HAWK attack](https://www.anthropic.com/news/discovering-cryptographic-weaknesses). For their {{AES}} result, their researchers needed to spend **several hundred hours just learning enough cryptography to verify it**. The result almost didn’t happen at all: some poor researcher spent three days prodding the model past its first assessment—that improvement was impossible.",
          "While the cryptography and mathematical advancements in recent months don’t add up to an industry-shaking event, it does raise an important question:",
          "**What happens to humanity’s control over AI when it takes 60 hours for a frontier model to find an answer, but humans hundreds of hours to check it?** Worse, what happens when we turn over the checks to automated systems instead of systematically working through the problems alongside AI?",
          "To answer these questions I find myself increasingly looking to the great philosophers of the past for guidance. There’s an interesting part in Plato’s Meno, wherein Meno asks Socrates **why knowledge is more valuable than opinion**, since, after all, both guide actions equally well. The external consequence is the same regardless of the inherent motivations behind them.",
          "This, and the rest of the exchange, is a dialogue about virtue and that from which virtue springs. I could write an article addressing these arguments on their own, but I’ll limit this particular insight to AI development in the current era.",
          "In the exchange, Socrates uses the images of Daedalus to explain the point to Meno. He tells Meno that images of Daedalus are so lifelike that if they’re not tied down, they **“play truant and run away.”**",
          "Meno initially doesn’t understand but Socrates clarifies: Daedalus machines are beautiful in and of themselves, but freedom makes them of little value. If they can simply stand up and run away, and there’s no one to observe them, their beauty serves little purpose. **Humanity is merely renting them for a time** and the true value is tied to the security of their presence.",
          "Opinions, as argued by Socrates, even the correct ones, are effectively the same. While true opinions abide among us, they are “beautiful and fruitful.” However, they run away from the human soul unless they are **tied down by reasoning out their cause**, which turns mere opinion ({{Doxa}}) into knowledge ({{Epistēmē}}).",
          "Anthropic, OpenAI, Google, and the other frontier labs can generate Doxa relatively easily and cheaply. However, it takes them significant effort and time to convert that Doxa to Epistēmē—opinion into verified knowledge. Now, we’re using automated systems to convert mathematical proofs into verified knowledge. **This only works if we trust and understand the systems themselves.**",
        ],
      },
      {
        heading: "What actually happened",
        figures: [{ id: "hawk", after: 8 }, { id: "verify", after: 10 }],
        paragraphs: [
          "Anthropic released the proof for a theoretical quantum algorithm—which I will never pretend I understand—against the math behind {{ML-KEM and ML-DSA}}. The encryption standards were created by {{NIST}} to provide security in a post-quantum future.",
          "As the crypto bros were relieved to learn, the method is far slower than existing methods at key sizes commonly used and there’s **no practical threat to deployed systems.**",
          "The Github repo discloses the formalization itself was written by AI. It’s been reported that the proofs are [over 500 pages](https://www.forbes.com/sites/jonmarkman/2026/12/01/anthropic-says-unreleased-claude-found-a-quantum-attack-on-encryption-math/).",
          "Approximately two weeks before Anthropic’s announcement, the company briefed cryptographers at MIT and then it was reviewed by 21 independent volunteer cryptographers within the [Cryptography Incident Review Group (CIRG)](https://cirg.org).",
          "That briefing is what caused a swell of rumors online with many “experts” claiming that Anthropic has broken {{RSA-2048}}.",
          "It’s important to establish **this didn’t happen**. Had RSA-2048 been broken, much of our digital lives would be under threat since RSA-2048 secures much of the internet. For example, an attacker could forge the {{certificate}} that tells your browser it’s really your bank’s login page. Operating systems, apps, and firmware updates use signatures based on RSA-2048 to distinguish a real update rather than a malicious attempt to subvert your system. {{SSH}} keys, VPNs, encrypted email, payment systems, and government ID would have all been at risk.",
          "In short, **catastrophe**.",
          "But what’s interesting about Anthropic’s results isn’t the proofs themselves, it’s how the progress has…progressed.",
          "{{HAWK}} survived [two rounds of NIST review over two years](https://thenextweb.com/news/anthropic-claude-mythos-cryptographic-attacks-hawk-aes) before a model found a flaw in 60 hours. Other researchers found HAWK attacks too, including one using [OpenAI’s Codex](https://www.deeplearning.ai/the-batch/claude-weakens-a-quantum-lock-anthropic-engineers-used-claude-mythos-to-identify-cryptographic-weaknesses-in-hawk-and-aes) 11 days before Anthropic even went public. **Internet-breaking discoveries are becoming a relatively cheap commodity.**",
          "Worse, [some experts have stated](https://www.livescience.com/technology/artificial-intelligence/ai-found-a-weakness-in-one-of-the-worlds-most-studied-encryption-systems-is-your-data-under-threat) that there was nothing magical in and of itself about the discoveries. AI had merely repurposed existing tools that had already been available to the wider public. They’re right and that’s the point. Sure, the disclosure process so far has worked, but **the question is whether it will continue to do so**.",
          "From a simple retelling of the facts in this article, we can see the explainability of model output has degraded. Back in July, an attack was discovered only with human input from an Anthropic researcher. By November, Anthropic credited both the discovery and the proofs to its models. In July, the output was verified by human researchers after several hundred hours. In November, we received AI-written Lean 4 proofs and 500+ pages checked by a machine.",
          "I’m not saying that automation is bad, it’s the underpinning of human technological achievement to this point. But it’s clear to see that **the Daedalus image has gotten loose and we need to know who’s going to hold the ropes**.",
        ],
      },
      {
        heading: "Pacing the Frontier: A Warning",
        figures: [{ id: "principles", after: 0 }, { id: "openshare", after: 3 }, { id: "poison", after: 8 }, { id: "coup", after: 10 }],
        paragraphs: [
          "Anthropic and OpenAI have tried to put forth their version of the future. In Amodei’s [We Must Pace the Frontier, Part 2](https://darioamodei.com/post/we-must-pace-the-frontier-part-2) he proposes five principles (one more than Plato’s four cardinal virtues):",
          "Amodei states the rules only apply at or near the {{frontier}}, but doesn’t define them. In fairness, it would be difficult to do so when the frontier is as spiky as its models. He admits “no one should trust self-regulation by large tech companies as a complete solution” and delayed Anthropic’s own next {{pretraining}} by at least six weeks. He has also [argued against a ban of open-weight models](https://axios.com/2026/07/27/anthropic-open-weight-ban-china-dario-amodei) and that models without dangerous capabilities are a “public good.”",
          "Still, it’s worth exploring the most controversial principle of his framework: an agency to block models past capability thresholds. AI governance doesn’t necessarily mean government crackdown and **any governmental agency that can block or hamper any model past an undefined threshold can be used to block {{open-weight}} frontier models without a direct ban**.",
          "Amodei’s Part 2 is quiet about open models, smaller companies, cybersecurity defenders, and other countries. That’s remarkable when the market is moving anyway. Amazon just released [Ergo](https://techcrunch.com/2026/12/01/amazon-releases-its-first-open-weight-model-ergo-to-protect-enterprise-exhaust/), a 1.1T {{parameter}} open-weight model on December 1st. It’s the closest competitor we have to Chinese open-weight models and it still trails behind [Kimi K3.1 Pro](https://www.marktechpost.com/2026/12/01/amazon-ergo-open-weight-coding-model/) on most public benchmarks (it scored well on Amazon’s internal benchmarks so take that for what you will).",
          "**Concentration at the frontier isn’t just an economic problem, it’s a security problem** that includes the whole world, including America’s adversaries.",
          "I read an interesting book while I was deployed to a {{Marine Expeditionary Unit}} back in 2018 or so. It was called Ghost Fleet by P.W. Singer and August Cole. I can’t remember if it was on the Marine Corps Reading List, or I was just generally interested in it at the time due to my ongoing Bachelor’s work.",
          "Regardless, it followed the opening salvo in a war between China and the United States. The good news is that the U.S. eventually won, but the opening days were an absolute disaster for the country. China had silently infiltrated the U.S. supply chain and embedded chips into all of the nation’s most advanced technology. In one of the initial scenes of the book, an advanced stealth fighter was lit up on Chinese radar because a chip inside the aircraft started broadcasting the aircraft’s position.",
          "We have a similar situation that could develop within the AI industry. If we pace the frontier in the way that Anthropic and OpenAI suggest, intentionally or unintentionally, crack down on open-source development, and refuse to let the market forces react to the full capabilities of internal lab models, we’re setting ourselves up for **a silent coup by our adversaries**.",
          "According to Anthropic themselves, it’s [fairly easy and cheap to backdoor and poison a model regardless of its size](https://www.anthropic.com/research/small-samples-poison). Should we limit the power of our markets to innovate, we risk our adversaries developing models that leapfrog our own and {{silently poison|poisoning}} them. My fear is that we would never see it happening.",
          "For a little while, the American public wouldn’t notice anything. Startups, local governments, and small businesses would adopt adversarial models because they’re cheap and performative. Your banking or utility app updates overnight, your kid’s school adopts AI tutors because the evidence has shown students are performing better on standardized tests (debatable because the tests and grading could also be compromised). Maybe your utility bill drops because we’ve found so many new efficiencies.",
          "But then, strange things start to happen. There’s a few odd power outages, maybe a hospital system glitches, or a stock trading halt is announced that no one in government can adequately explain. It’s all just a series of small “software glitches.” One morning, systems just become untrustworthy, your card declines, the power flickers, the newsrooms can’t agree because the AI tools they use to filter and analyze reporting are compromised too.",
          "There will be no invasion or public announcement by a rival nation. No, the negotiations will happen behind the scenes. **The downfall of our nation will be a series of policy shifts** that make the country unrecognizable.",
          "Ironically, secrecy and silence from the frontier labs wouldn’t prevent any of that scenario taking place. It would only leave the public vulnerable because they can’t identify the full scope of the {{attack surface}}.",
          "A {{backdoor}} into the heart of a closed model is only as discoverable as an Anthropic or OpenAI internal audit. Yet, a backdoor in an open model can be tested, experimented against, and patched by **a virtual army of {{white hats}}** who do it for the love of the game rather than a pursuit of profit (not counting the {{bounty hunters}}).",
          "Transparency from the likes of Anthropic and OpenAI doesn’t make poisoning impossible. **It makes it possible to identify, recognize, and respond.**",
        ],
      },
      {
        heading: "So what should we do?",
        figures: [{ id: "cves", after: 3 }],
        paragraphs: [
          "The country and the frontier labs need to take AI governance seriously and not in the performative way that asks government to pick the winners. **Government has a role to play, but its job should be keeping the field open, not gating it.** We need to turn openness from a slogan into operational guidelines. We don’t need to pace the frontier, we need to harness it with the wisdom of the market. To that end, I suggest four approaches:",
          "### A public vulnerability database for AI models",
          "Frontier labs need to prepare the wider market. They need to take all the myriad {{attack vectors}}, poisoning signatures, and failure conditions and put them somewhere publicly available. There needs to be an established industry standard for {{responsible disclosure}} delay (I would support this as legislation to deter disclosure outside standard processes. You know, like a random guy posting vulnerabilities to social media for internet clout and tipping off bad actors before at-risk institutions even have the opportunity to patch).",
          "Every player in the market needs to start building their defenses from the same playbook so that the people interested in building cybersecurity models don’t have to work in the dark. **They need to be able to see the entire attack surface** that may only exist inside of the frontier labs.",
          "We already have the [Vulnerabilities Equities Process](https://trumpwhitehouse.archives.gov/sites/whitehouse.gov/files/images/External%20-%20Unclassified%20VEP%20Charter%20FINAL.PDF). We should borrow that framework, apply it to private companies, and make it binding (for all my Libertarians out there, we would need to define which industries very specifically).",
          "### Independent verification and sign-off",
          "We need observability from our model outputs. **A result should count only after independent experts can confirm the formal proofs match the claims** and be able to do so with more than one model or organization. I would support volunteer panels like CIRG made permanent by law and funded. Just because we have machines to check the proofs doesn’t mean we shouldn’t have humans still check the inputs and outputs.",
          "### Cybersecurity access by right",
          "Qualified industries (healthcare, utilities, security firms) should get **frontier defensive tools through a publicly administered program**, not by a frontier lab’s invitation. The program needs clear criteria, but coming through the government would restore the sense of trust and security that there’s an accountable hand on the ropes without stifling market forces.",
          "### Public, defined thresholds",
          "The government needs to step forward either through congress or an independent agency to **clearly set the threshold for “frontier” models**. Give the thresholds sunset and review dates and then anything underneath the threshold should be protected as public infrastructure without the onerous regulations that Anthropic is likely to suggest. Then, challengers can shape where the frontier is instead of the established incumbents.",
        ],
      },
      {
        heading: "Conclusion",
        paragraphs: [
          "None of these proposals are perfect. There are always going to be tradeoffs. Open weights, once released, can’t be recalled. However, my fourth proposal likely limits the worst of the damage from dangerous capabilities without stifling the market to the degree that we can’t innovate our way out of these alignment problems.",
          "Right now the frontier labs are deciding how to do their own AI governance (and it can be argued they’re doing a responsible job). I suggest we codify these proposals not only to protect the frontier, but to also protect the market innovators that ultimately determine where the frontier can be.",
          "For Socrates, knowledge is only knowledge when society can reason through the cause. If only a machine and a few select companies are the only ones who can do the reasoning, **society itself only possesses doxa—belief backed only by trust**.",
          "The answer is not to stop building our beautiful Daedalus images, it’s to ensure that **more than one person can tie the knot and more than one company can inspect it**. After all, just because we stop building, doesn’t mean our adversaries will too. Then it won’t be our hands on the ropes at all, and we may find ourselves tied up alongside our creations.",
        ],
      },
    ],
  },
  {
    slug: "the-last-frontier",
    art: "last-frontier",
    title: "The Last Frontier",
    subtitle: "A parent’s grief in the age of AI",
    published: "2026-11-27",
    description:
      "AI is taking the walls off childhood. A father’s grief, and the case for the walls our children have to build for themselves.",
    cover: {
      src: "/media/blog/the-last-frontier.jpg",
      alt: "A father holds the hands of his two young sons, the three in silhouette under a tree. Behind them the Earth glows at sunrise; ahead, a red desert runs out to a launch pad under Mars. Lettering reads: The Last Frontier, a parent’s grief in the age of AI.",
      width: 1983,
      height: 793,
      titled: true,
    },
    ogImage: "/media/blog/the-last-frontier-card.png",
    ogAlt: "A line drawing of a rocket on a launch table, pulled apart into three stages, with a small planet above it, beside the title: The Last Frontier, a parent’s grief in the age of AI.",
    sections: [
      {
        heading: "A Defensive War",
        paragraphs: [
          "When my first son was born, my wife and I drafted a text to send to our respective families. We asked that **no one post the photos of our child to the internet**. In 2022, that was considered a minor scandal.",
          "Even then, parents were already **fighting a defensive battle** for the brains and health of our children.",
          "We learned that Moonbug, the company behind the popular children’s cartoon Cocomelon, had been [deliberately engineering its show to hold children’s attention](https://www.nytimes.com/2022/05/05/arts/television/cocomelon-moonbug-entertainment.html). **“Cocainemelon” and “CoComelon zombies”** were what other parents called it, and they weren’t wrong.",
          "Meanwhile, my wife was fastidiously **checking the ingredient labels of every item in our pantry** to remove anything remotely associated with developmental or hormonal disruptions.",
          "Now, in 2026, **our photo ban seems remarkably prescient**. Bad actors can (and do) use AI to create [sexualized images of children](https://www.iwf.org.uk/aireport) or use the photos in elaborate extortion scams. The news tends to follow the effect on teenagers, but the darker side of the trend is the extraordinary number of predators being arrested for [AI-generated CSAM](https://www.nbcnews.com/tech/security/ai-child-exploitation-crisis-rcna259409).",
          "**Every one of those threats had a countermeasure**. Don’t post the photo to Facebook. Limit screen time. Read the back of the package. **The danger lived outside our home**, and a little discipline from us and a rule at the door could keep it there.",
        ],
      },
      {
        heading: "Through the Back Door",
        figures: [{ id: "door", after: 0 }],
        paragraphs: [
          "But AI won’t stay outside our carefully curated home. **It’s coming in the back door** as the helpful tutor, the digital companion and the patient voice baked into every app, system, or product.",
          "The worst part? It’s going to be really good at those roles. Maybe better than any human. **Likely better than any parent**.",
          "On one hand, as a techno-optimist, I can imagine a world where my kids can get **personalized, infinitely patient instruction** about any topic. Even better, I can leverage their existing interests to sneakily teach them fundamental concepts (my kids’ current obsession is Pokémon, so I’m building a Claude artifact that pairs Pokémon with learning to read).",
          "On the other hand, AI is a tool. **It’s an amplifier**. It’s a magnifying glass for both the lighter and darker aspects of our nature. It can encourage [delusions in vulnerable people](https://www.apa.org/monitor/2026/09/ai-psychosis). It can be overly servile and conciliatory. It pushes back in the most useless ways, and is **encouraging when the user likely needs a reality check**. It can be both infantilizing and flattering in a single conversation.",
          "AI is Cocomelon injected into the already predatory algorithms of social media, advertising and sales. It’s **a drug that passes straight through the blood-brain barrier**.",
        ],
      },
      {
        heading: "The Broken Playbook",
        figures: [{ id: "playbook", after: 1 }],
        paragraphs: [
          "Protecting my sons is only half my job as their father. The other half is preparing them, and **that’s where I find myself adrift**. My parents knew what to do even if it wasn’t perfect: a good school district, then maybe a few years in uniform (naturally, the USMC), finally a trade or a degree. Do those things, and you’d have a reasonably successful middle-class life.",
          "Sure, the path could be hard (made easier by the right decisions, the right timing, and a helping of luck or prayer), but you could see where it ended. My boys are now 3 and 4, and despite my love of SciFi and AI, **I can’t see where any path ends**.",
          "This fall, AI proved the [quasi-Riemann hypothesis](https://quantamagazine.org/ai-proved-the-quasi-riemann-hypothesis-what-happens-now-20261019). It was already the best chess and Go player in the world. There are entire swathes of “[dark factories](https://www.manufacturing.net/operations/blog/22948773/the-tech-enabling-chinas-dark-factories)” in China where products are manufactured and finished without human intervention. It seems that **every week a frontier lab is releasing a model or feature that eliminates another white-collar job**. Soon, we’ll have humanoid robots for the mundane household chores that we don’t want to do.",
          "From 2022 to 2026, AI has quietly and quickly begun rewriting the human experience. You merely need to read the science fiction heroes of the past to understand where we’re at now. From Isaac Asimov to Frank Herbert we know what the singularity looks like and for anyone in doubt: **It’s here**.",
          "As a man who loves all things technology and science fiction, it’s exhilarating. As a father, it’s terrifying and I grieve for my children. I grieve for **the life they’ll never get to live: the hard one**. It’s a strange thing for a father to wish for, but I mean it more every day.",
          "Oh, they’re not in danger of dying. In fact, there’s good reason to believe that at our current pace of technological improvements, my children may be **the last generation that has to fight death at all**.",
          "No, I grieve for **their minds—for their souls**.",
        ],
      },
      {
        heading: "Cheat Codes On",
        figures: [{ id: "cheats", after: 1 }],
        paragraphs: [
          "Their game of life is one where **all the cheat codes are on**. Where a brain-machine interface allows them to offload all their cognitive labor to a helpful AI. They get to play life with their own personal Cortana. It’s a beautiful, tragic future.",
          "Any gamer who has played with the cheat codes on knows how that story ends. For twenty minutes, it’s great. Unlimited power and optionality is at your fingertips. It’s a cocaine rush of fun…until it isn’t. Eventually, you stop playing the game, not because the game was difficult, but **because it stopped meaning anything**. Sometimes, you don’t even return to the game—you’ve mined it for the maximum benefit until it’s nothing but a vague memory in your Steam library.",
          "**A game is only worth playing because of its limits**: the boss you can’t beat yet, the level you have to grind. No restrictions—no achievements. Just as light defines darkness, **our limitations define our passions**.",
        ],
      },
      {
        heading: "Bread and Circuses",
        figures: [{ id: "growth", after: 1 }, { id: "filter", after: 5 }],
        paragraphs: [
          "Governments can see the transformation coming too, and they’re doing what governments know how to do: **write checks and talk around the problem** without actually doing anything. To be fair, I’m not sure they can do anything. Chekhov’s gun is on the mantel, and if we don’t pick it up, a rival power will.",
          "As of this summer, American babies born between 2025 and 2028 can get [$1,000 in a Trump Account](https://www.nbcnews.com/business/business-news/trump-accounts-baby-qualify-1000-rcna247135), invested in the stock market until they turn 18. SpaceX’s president has already [given a share to two million kids](https://semafor.com/article/07/06/2026/spacex-no-2-exec-donates-320-million-of-stock-to-trump-accounts), and Elon Musk has [pledged a SpaceX share to every child in America](https://www.semafor.com/article/10/19/2026/musk-to-gift-spacex-shares-to-american-children) next year, calling it “the first of many.” By the time my children are ready to retire (if that even means anything in the not too distant future) their generation could have **a small fortune waiting in those accounts**.",
          "Officials pitch it as ownership of America’s future—a stake in capitalism writ large. I see it for what it is: **bread and circus, opium for the masses**, a safety net for a generation that may not have a job to provide meaning.",
          "Maybe that cushion keeps a roof overhead and food on the table. But **dollars don’t buy self-actualization**. Look no further than the elites in our society with plenty of dollars but a pittance of purpose. Too many of them crash into moral depravity, crushing depression, or drug-induced lethargy.",
          "Maybe that’s our Great Filter: **finding purpose through discipline**. Fail it, and the elites’ fate waits for all of us.",
          "The Great Filter started as an idea about life among the stars: that the universe looks empty because most civilizations never make it off their home world due to some unknown circumstance. If we pass our Filter, there’s still **one place left where the stakes are real** and not even AI can switch off all the limitations.",
        ],
      },
      {
        heading: "The Last Frontier",
        figures: [{ id: "distance", after: 1 }],
        paragraphs: [
          "I find myself **arguing for the progress I dread most**. I believe that AI has, or soon will, solve all the mysteries of the Earth. Next, it will help my sons solve the mysteries of the heavens, riding along in their heads as synthetic passengers on the human journey. It’ll be Cortana for everyone.",
          "The heavens will still be cold and alien. Mars will kill you if you’re careless. Physics and natural laws care little for the frailty of humanity and the distance between stars doesn’t shrink no matter how intelligent your copilot is. **Space is the last place where the limits are real** and no one can vote, legislate, or code them away.",
          "Humanity has always needed somewhere to point its restlessness—the hole in the heart that can never quite be filled. We explored the West, the depths of the Mariana Trench, the frigid desolation of Antarctica, and the dusty surface of the Moon. With AI, we’re even exploring the intricacies of life itself. **We’re running out of frontiers** to explore, expand, and exploit.",
          "My sons’ generation will have to **find their frontier off-world**.",
          "That’s why I grieve. I used to think my kids would have to move across the country, maybe to another continent, to pursue their dreams. Now, I suspect the most meaningful lives open to them will be **lived somewhere I can’t follow**, and I’ll be the one telling them they need to go.",
        ],
      },
      {
        heading: "Walls We Build Ourselves",
        figures: [{ id: "wall", after: 2 }],
        paragraphs: [
          "But grief isn’t a plan, and navel-gazing isn’t a purpose. I can’t wait for a trip to Mars to teach them that **limitations are a gift**.",
          "So, in my house, **we start small**. They wash their own dishes, they put away their toys, they make their beds. They don’t get to eat sweets before they eat their dinner. They rarely if ever get to watch TV. We read books, we put together puzzles, we play logic games, and we eat dinner as a family with no electronics in sight.",
          "We teach them to treat people with kindness and respect, even when no one is keeping score. They step onto the mat at Taekwondo to get knocked down by kids who are better and bigger than them **so they learn to get back up**.",
          "On this side of the singularity, none of this is necessary. **But that’s the point**. In a world where an Optimus robot can wash the dishes, where their only friend could be an AI companion, where an LLM can do all their thinking for them, their lives can shrink to whatever size feels comfortable. **We hope they’ll choose bigger**. We hope their lives will stretch into the stars.",
          "Values, discipline, morality, faith, and philosophy aren’t old-fashioned in the age of AI. They might be the only things AI can’t take from you because **you have to build them for yourself**.",
          "Someday my sons may walk among the stars. **Tonight, they put away their dishes**.",
        ],
      },
    ],
  },
];

/** "2026-11-27" → "November 27, 2026", fixed to UTC so the build machine's zone cannot shift the day. */
export function formatDate(iso: string) {
  return new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });
}
