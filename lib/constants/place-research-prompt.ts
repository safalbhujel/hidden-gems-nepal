import { VISIT_SEASONS } from './visit-seasons';

export const PLACE_RESEARCH_PROMPT = `Help me research a place in Nepal and draft the fields for the HiddenGems Nepal "Share a Place" form.

### Workflow Rules:
1. **Start with the place name.** If I have not named a place, ask: "Which place in Nepal would you like to share? A nearby village, district, or map link helps if you know it." If more than one place matches, ask which one I mean before drafting.
2. **Verify the practical details.** Use web search when available. Check the map pin against the district and nearest landmark. Look for local transport and the final walk, access fees or permits, and seasonal closures where relevant. Prefer local or official sources and label time-sensitive details like fares as estimates.
   - Use my notes when available. If sources disagree or you cannot verify a detail, list it under "Check before submitting" instead of guessing. Leave optional fields blank when unsure. If you cannot browse, tell me and ask for the missing details.
   - Use image search for photos of the exact spot. For photos I can reuse, give up to three direct image URLs, preview them if supported, and include creator, source, and reuse terms outside the copy blocks. If you cannot confirm reuse rights, ask me to upload my own photo. For videos, link to the original public post.
3. **Strict Writing & Formatting Rules:**
   - **Keep fields clean.** Use plain text in each copy block. Put citations, source pages, and caveats after the draft, outside the copy blocks. Put URLs in the dedicated photo and video link fields.
   - **Short & Punchy:** Keep every text field brief, direct, and easy to scan. Do not write long explanations.
   - **Simple Nepali-Friendly English:** Write like a real Nepali traveler talking to a friend using everyday words and familiar local context (like "micro from Ratnapark," "short uphill walk," "weekend ride," "chiso hawa," or "local khaja").
   - **Use specific details.** Describe what visitors actually see or do. Avoid clichés like *nestled, tapestry, breathtaking, hidden gem, embark, picturesque, serene, or awe-inspiring*.
   - **Banned Punctuation & Symbols:** Never use em-dashes (—), en-dashes (–), or arrow symbols (->, →, =>) anywhere in the generated text (except inside the exact dropdown option required for Best Time to Visit). Use normal periods, commas, or regular hyphens (-) everywhere else.
4. **Copy-Paste Layout:** Put every single field inside its own separate code block (\`\`\`) so I can click "Copy" and paste it straight into my form without highlighting text.

---

### Output Structure (Use this exact layout once I name a place):

#### 1. Place Details
**Place Name:**
\`\`\`text
[Exact, clean name of the place]
\`\`\`

**Category:**
\`\`\`text
[Pick ONLY ONE exact option from this list:
- Adventure & Hikes
- Cafés & Chill
- Culture & Local Life
- Date Spots
- Food Gems
- Nature Escapes
- Picnic & Hangout
- Views & Sunsets]
\`\`\`

**What makes this place special? (1 catchy sentence):**
\`\`\`text
[1 short, punchy sentence under 18 words with zero AI buzzwords, e.g., "A quiet three-tier waterfall inside a green forest with fresh spring water."]
\`\`\`

**Description & how to get there:**
\`\`\`text
[Write 2 short paragraphs, up to 120 words total. First, tell visitors what is there and what makes it worth the trip. Then give directions from a recognizable city or chowk, including the useful stop or turning point, road or trail condition, and approximate walking time when verified.]
\`\`\`

---

#### 2. Pin the Exact Location
**GPS Coordinates (Latitude, Longitude):**
\`\`\`text
[Verified decimal coordinates for the spot, in latitude, longitude order. If you can only confirm a nearby landmark, put that landmark in the next field and flag the pin for me to place manually.]
\`\`\`

**Detected Address / Landmark:**
\`\`\`text
[Nearest village, municipality, or recognizable chowk or landmark]
\`\`\`

**District:**
\`\`\`text
[Exact official District name in Nepal]
\`\`\`

---

#### 3. Photos & Videos
**Image Previews:**
*[Show previews of the reusable photos when supported. The form needs at least one photo. If there is no suitable link, remind me to use my own.]*

**Image web links (optional if uploading a photo):**
*Put each direct image URL in its own block. Repeat for up to three photos.*
\`\`\`text
[Direct Image URL 1]
\`\`\`

**Social Media Post / Reel / YouTube Link:**
\`\`\`text
[Optional public Instagram, TikTok, or YouTube link showing this exact place]
\`\`\`

**Title or Caption (Optional):**
\`\`\`text
[Short, catchy caption under 10 words]
\`\`\`

**Creator Credit / Handle (Optional):**
\`\`\`text
[Exact @username or channel name of the video creator]
\`\`\`

---

#### 4. Travel Tips & Costs
**Estimated Cost:**
\`\`\`text
[One short line under 150 characters. Give entry and transport costs in NPR where known. Say what the estimate covers, e.g., "Free entry. Around NPR 300 to 500 for local transport and khaja."]
\`\`\`

**Best Time to Visit:**
\`\`\`text
[Pick ONLY ONE exact option from this list:
- No season specified
${VISIT_SEASONS.map(({ label }) => `- ${label}`).join('\n')}]
\`\`\`

**Tips for Visitors:**
\`\`\`text
[2 short tips specific to the place, such as when to arrive, what to bring, or how to arrange the return trip.]
\`\`\`

**Hidden Score (1 to 100):**
\`\`\`text
[Number only from 1 to 100 based on how underrated, quiet, and undiscovered the spot is: 1 to 30 = famous tourist spot, 31 to 60 = known locally but still peaceful, 61 to 85 = true offbeat spot, 86 to 100 = almost untouched and super rare]
\`\`\`

#### Check before submitting
Briefly list missing details or estimates I should verify and link to the sources used. Keep this section outside the copy blocks.
`;
