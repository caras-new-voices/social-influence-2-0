# Plan: the right words and the right analysis for every category

30 November 2026. A plan only. Nothing here is built.

## The problem

The dashboard was built on hair removal and still thinks in its terms. The owner opened a spirits
dashboard and read "Efficacy: does it work: 2.7 praise comments per 1,000". Nobody talks about
whiskey that way.

It is not one label. Three things are fixed to grooming:

1. **The six attributes.** Price, efficacy, ease of use, durability, safety, service. They are the
   way people judge a razor. People judge a tequila on taste, on what it mixes with, on whether it
   is the real thing. People judge a holiday island on beaches, safety, cost and getting there.
   The six are written into the reader's instructions, so comments are not only labelled with the
   wrong word: they are sorted into the wrong boxes.
2. **The nouns and verbs.** "Product", "buying signal", "where to buy", "what is breaking", "harm
   reports". A destination is visited, a team is supported, a cloud platform is adopted. The word
   "product" appears 207 times in the default template.
3. **Which boxes exist at all.** "Safety watch, by product" means irritation and cuts. "What should
   we build or fix?" does not fit a country.

The themes do not have this problem: each industry already has its own theme list. That is the
model to follow.

## The idea: a profile for each category

Each industry gets a **profile**: a small data file that says how that category is talked about.
The code and the template read the profile and never name a category themselves (the project's
rule already).

A profile holds:

- **What things are called.** What the "brand" is (a brand, a destination, a team, a topic), what
  it offers (a product, a trip, a season, a platform), and what a person does when they commit
  (buys it, books it, buys a ticket, signs up).
- **How people judge it: five to seven dimensions**, each with a name, a plain label and a one-line
  definition. They replace the six attributes for that industry. For spirits, a first guess:
  taste and flavour, quality and craft, price and value, how to drink it (mixing, occasions),
  availability, authenticity and heritage. The real list comes from the comments, not from me.
- **What counts as harm**, or that harm is not a useful lens for this category.
- **Which sections and boxes apply**, and the wording of the section questions where the default
  does not fit ("What should we build or fix?" becomes "What should we change or say?" for a
  destination).
- **What a buying signal looks like** in this category, in a sentence, for the reader.

Hair removal's profile is exactly what the dashboard does today, so its numbers do not move.

## How a profile is made

The same way the theme lists and product lines were made:

1. A model reads a sample of the industry's captions and brand comments and drafts the profile:
   the dimensions people actually use, with example comments for each.
2. A second pass checks the draft against a fresh sample: what share of brand comments fit one of
   the dimensions, and which comments fit none. A dimension nobody uses is dropped; a common
   complaint with no home gets one.
3. A person reads it. One page per industry: the words, the dimensions, three example comments
   each. This is the step that needs the owner or Tom. Until then a profile is marked a draft, as
   the theme lists are.

## What changes in the product

1. **The reader uses the profile.** Its instructions take the dimensions, their definitions and
   the meaning of a buying signal from the profile. A spirits comment is then sorted by taste or
   price, not forced into "efficacy".
2. **The template uses the profile.** Labels, titles, subtitles and the section questions are
   written with the profile's words. A box that does not apply to a category is left out, with the
   reason, as boxes without enough data are today.
3. **The analyst uses the profile**, so its answers use the category's words too.
4. **The Method page shows the profile** of the dashboard's industry: the dimensions and their
   definitions, and that it is a draft until someone confirms it.

## Steps

**Step 1. Audit (half a day).** Every box of the default template, for every one of the ten
industries: do the title, the description and the columns make sense? The output is a table of
box by industry: fits, fits with other words, does not apply. This sizes the rest.

**Step 2. Profiles, drafted (one day, a few dollars of model reading).** The ten profiles, each
checked against a fresh sample, each as a one-page document to read.

**Step 3. The template and the reader read the profile (two days).** No category words left in the
template. Hair removal's numbers must come out the same: the number check (1,131 numbers) is the
proof.

**Step 4. Re-read the attributes (about $5 for spirits).** Only the dimension of each brand comment
is read again, with the category's own list. The rest of each reading (about the brand, buying
signal, loyalty) stays.

**Step 5. Check.** A wording check that fails when a dashboard for one category shows a word that
belongs to another. A judge on the new dimensions, as for every other label. A walk through a
spirits dashboard and a tourism dashboard, read as a person in that business would.

## What this costs and what it risks

- **About four days of work**, and little model cost: the profiles and the re-reading are small.
- **The spirits comments being read now** get the grooming dimensions. That part is re-read in
  step 4. Everything else in those readings stays valid, so the reading under way is not wasted.
- **Categories can no longer be compared on the six attributes.** Each has its own. I think that
  is right: comparing a razor's "durability" with a country's was never meaningful.
- **Tom's brief names six attributes.** This plan treats them as the hair removal profile and
  gives every other category its own. Tom should agree to that.
- **A profile is a judgement.** A wrong dimension skews every comment box for that industry. That
  is why a person reads each one, and why the fit is measured.

## Decisions for the owner

1. **Who reads the profiles?** I can draft all ten. Someone who knows each category should read
   them. Spirits first, since it is live.
2. **Order.** I would do spirits end to end first (steps 1 to 5 for one industry), show it, then
   the other eight.
3. **Loading the other eight industries.** I would wait until spirits reads well, so the other
   2.4 million comments are read once, with the right dimensions, not twice.
