/**
 * Plain-language definitions for the jargon in the essays. In an essay's text,
 * write {{term}} to underline a word and show its definition on hover, focus or
 * tap. When the words on the page differ from the entry, write
 * {{words on the page|entry}}. Entries are matched without regard to case.
 * Mark only the first use of a term in an essay, so the page stays quiet.
 */
export const glossary: Record<string, string> = {
  "aes": "Advanced Encryption Standard. The cipher that scrambles most web traffic, Wi-Fi and stored data. A US standard since 2001.",
  "attack surface": "Every point where an attacker could try to get into a system. The bigger and less understood it is, the harder it is to defend.",
  "attack vectors": "The specific routes an attacker uses to break in: a flaw, a trick, a weak password, a poisoned input.",
  "backdoor": "A hidden way into a system that skips its normal protections. In AI, a model trained to misbehave only when it sees a secret trigger.",
  "black hat": "A hacker who breaks into systems for profit, spite or sabotage: the opposite of a white hat.",
  "bounty hunters": "Security researchers who find flaws for the cash rewards (bug bounties) that companies pay for reporting them.",
  "certificate": "A digital ID card a website presents to prove it is who it says it is. Your browser checks it before showing the padlock.",
  "compute": "Computing power: the processors, time and electricity it takes to train or run an AI model.",
  "doxa": "Greek for opinion or belief. For Plato, a belief can be true and still not count as knowledge.",
  "dual-use": "Technology that serves peaceful and harmful ends alike, like a model that finds software flaws for defenders and attackers.",
  "epistēmē": "Greek for knowledge. For Plato, a true belief becomes knowledge once you can reason out why it is true.",
  "flock cameras": "License-plate reader cameras made by Flock Safety. Thousands of US police departments and neighborhoods use them to log passing cars.",
  "frontier": "The most capable AI models in existence at a given moment, and the handful of labs that build them.",
  "glaucon": "Plato’s older brother and a speaker in the Republic. He tells the story of the Ring of Gyges to argue that people are just only because they fear getting caught.",
  "hawk": "A digital signature scheme designed to resist quantum computers, under evaluation by NIST. Not in use.",
  "kompromat": "Russian for compromising material: secrets gathered to blackmail or control someone.",
  "lean": "A proof assistant: software that checks every step of a mathematical proof and refuses anything that does not follow.",
  "marine expeditionary unit": "A Marine force of about 2,200 that deploys aboard Navy ships, ready to respond to a crisis anywhere.",
  "ml-kem and ml-dsa": "Two encryption standards NIST published in 2024 to protect data and signatures from future quantum computers.",
  "nist": "The National Institute of Standards and Technology, the US agency that sets the encryption standards government and industry use.",
  "open-weight": "An AI model whose trained parameters are published, so anyone can download, run, study and modify it.",
  "p vs np": "The biggest open question in computer science: whether every problem whose answer is easy to check is also easy to solve. Most experts expect the answer is no, written P ≠ NP.",
  "panopticon": "Jeremy Bentham’s 1791 prison design: a guard in a central tower can see every cell, and no prisoner can see the guard.",
  "parameter": "One of the adjustable numbers inside an AI model. 1.1T means about 1.1 trillion of them; more usually means more capable.",
  "patriot act": "The 2001 law, passed after 9/11, that widened the US government’s surveillance powers, including over phone and internet records.",
  "poisoning": "Slipping malicious examples into the data a model learns from, so it picks up hidden behavior its makers never intended.",
  "post-quantum": "Encryption designed to stay secure even against a large quantum computer, which could break much of today's encryption.",
  "pretraining": "The first and most expensive stage of building an AI model, where it learns from a vast body of text.",
  "proof assistant": "Software that checks every step of a mathematical proof and refuses anything that does not follow.",
  "responsible disclosure": "Telling the people responsible for a flaw privately, and giving them time to fix it, before telling the world.",
  "rsa-2048": "A widely used encryption method with 2,048-bit keys. It secures much of the internet: websites, software updates, VPNs and more.",
  "ssh": "Secure Shell, the encrypted connection engineers use to log in to and run remote computers.",
  "stock act": "The Stop Trading on Congressional Knowledge Act of 2012. It bars members of Congress from trading on inside information and makes them report trades within 45 days. Filing late usually costs $200.",
  "struggle session": "A Mao-era public ritual where people were forced to confess and were denounced by a crowd. Now shorthand for mass public shaming.",
  "white hats": "Ethical hackers who break into systems to find flaws so they can be fixed, not exploited.",
};

/** The definition for a term, or undefined when there is none. */
export const define = (key: string) => glossary[key.trim().toLowerCase()];
