# Demo script (about 3 minutes)

**Setup:** put `nagrik-awaaz-voices.zip` next to the `Dockerfile`, then `docker compose up -d --build` (first build downloads the open-source speech models, about 510 MB). Laptop needs internet for the map tiles. Laptop shows http://localhost:8080 on the **City dashboard** tab. Phone (Chrome) shows the same app over https on the **File** tab, language हिन्दी. Volume up.

**0:00 – Problem (15 s).** "A pothole in Koramangala gets reported fifteen times on five portals, in English, and nobody knows which one matters. Nagrik Awaaz lets people say it once, in their own language, and turns all those voices into one ranked ticket."

**0:15 – The city right now (20 s).** On the laptop: the map, hotspots, and KPIs. "Thirty open problems, twelve past their deadline, ranked by a priority score: urgency, how many citizens, safety hazards, overdue." (Sample data, marked as such.)

**0:35 – Speak (20 s).** On the phone, tap the mic and say (the footer shows "Voice input: Open-source speech server", so no Google or paid API is involved):
> "कोरमंगला 5th block में स्कूल के सामने बड़ा गड्ढा है, दो दिन से बाइक वाले गिर रहे हैं"

The form fills itself: Pothole, Koramangala, 5th Block, opposite school, high urgency, "people falling".

**0:55 – No duplicates (25 s).** The green card: "14 citizens have already reported this, In progress". The app says so in a natural Hindi voice (open-source AI4Bharat voices, running in the container). Say **"हाँ"**. Receipt: "+1 ADDED, You and 14 others". On the laptop, Koramangala's count ticks to 16 live.

**1:20 – A new problem, in Kannada or English (30 s).** File another, switch to ಕನ್ನಡ, tap the mic and say:
> "ದೊಮ್ಮಲೂರು 3ನೇ ಕ್ರಾಸ್ ನಲ್ಲಿ ಬೀದಿ ದೀಪ ನಾಲ್ಕು ದಿನದಿಂದ ಕೆಟ್ಟಿದೆ"

(Or skip the area and tap **Use my location**.) Say "ಹೌದು". Receipt shows priority, the department, and "action due by Wednesday". Tap **Track it**.

**1:50 – Department acts, citizen sees it (30 s).** On the laptop the new complaint is in the queue. Tap **Assign**, then **Start work**. On the phone the timeline moves to "In progress" by itself.

**2:20 – Bad network (20 s).** Turn on airplane mode, file one more. "Saved on this phone, will be sent when you're back online." Turn airplane mode off; it appears on the dashboard.

**2:40 – Close (15 s).** "Three languages, one sentence, no duplicate tickets, a live queue ranked by what hurts most. It runs in one small container."

Backup if the mic fails: tap the example chips (marked as samples) or type in "Can't speak right now?". Same flow.
