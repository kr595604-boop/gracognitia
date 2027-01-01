
import { useEffect, useState } from "react";
import "./App.css";

const categories = [
  { icon: "⚛️", en: "Science", hi: "विज्ञान" },
  { icon: "🏛️", en: "History", hi: "इतिहास" },
  { icon: "🌍", en: "Geography", hi: "भूगोल" },
  { icon: "💻", en: "Technology", hi: "प्रौद्योगिकी" },
  { icon: "💡", en: "Philosophy", hi: "दर्शन" },
  { icon: "🎨", en: "Arts & Culture", hi: "कला और संस्कृति" },
];

function App() {
  const [selectedLanguage, setSelectedLanguage] = useState(
    localStorage.getItem("gracognitia-language") || ""
  );
  const [search, setSearch] = useState("");
  const [results, setResults] = useState([]);
  const [suggestions, setSuggestions] = useState([]);
  const [searchHistory, setSearchHistory] = useState(() => {
    try {
      return JSON.parse(
        localStorage.getItem("gracognitia-search-history") || "[]"
      );
    } catch {
      return [];
    }
  });
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [article, setArticle] = useState(null);
  const [answer, setAnswer] = useState("");

  const hindi = selectedLanguage === "hi";
  const wikiLanguage = hindi ? "hi" : "en";

  useEffect(() => {
    localStorage.setItem(
      "gracognitia-search-history",
      JSON.stringify(searchHistory)
    );
  }, [searchHistory]);

  useEffect(() => {
    if (search.trim().length < 2 || article || !selectedLanguage) {
      setSuggestions([]);
      setShowSuggestions(false);
      return;
    }

    const controller = new AbortController();

    const timer = setTimeout(async () => {
      try {
        const encoded = encodeURIComponent(search.trim());

        const wikiUrl =
          `https://${wikiLanguage}.wikipedia.org/w/api.php?` +
          `action=opensearch&search=${encoded}&limit=6&namespace=0&format=json&origin=*`;

        const wikidataUrl =
          `https://www.wikidata.org/w/api.php?` +
          `action=wbsearchentities&search=${encoded}&language=${wikiLanguage}` +
          `&uselang=${wikiLanguage}&limit=6&format=json&origin=*`;

        const [wikiResponse, wikidataResponse] = await Promise.all([
          fetch(wikiUrl, { signal: controller.signal }),
          fetch(wikidataUrl, { signal: controller.signal }),
        ]);

        const wikiData = await wikiResponse.json();
        const wikidata = await wikidataResponse.json();

        const combined = [
          ...(wikiData[1] || []).map((title) => ({
            title,
            source: "Wikipedia",
          })),
          ...(wikidata.search || []).map((item) => ({
            title: item.label,
            source: "Wikidata",
          })),
        ];

        const unique = [];
        const seen = new Set();

        combined.forEach((item) => {
          const key = item.title.toLowerCase();
          if (item.title && !seen.has(key)) {
            seen.add(key);
            unique.push(item);
          }
        });

        setSuggestions(unique.slice(0, 10));
        setShowSuggestions(unique.length > 0);
      } catch (error) {
        if (error.name !== "AbortError") {
          setSuggestions([]);
          setShowSuggestions(false);
        }
      }
    }, 400);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [search, wikiLanguage, article, selectedLanguage]);

  useEffect(() => {
    if (!loading && (results.length > 0 || message)) {
      document.getElementById("search-results")?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    }
  }, [loading, results, message]);

  useEffect(() => {
  window.history.replaceState({ view: "home" }, "", "/");

  const handlePopState = (event) => {
    const view = event.state?.view || "home";

    if (view === "search") {
      setArticle(null);
      setSearch(event.state.query || "");
      setTimeout(() => {
        document.getElementById("search-results")?.scrollIntoView({
          behavior: "smooth",
          block: "start",
        });
      }, 100);
    } else {
      setArticle(null);
      setResults([]);
      setAnswer("");
      setMessage("");
      setSearch("");
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  window.addEventListener("popstate", handlePopState);

  return () => {
    window.removeEventListener("popstate", handlePopState);
  };
}, []);
async function handleSearch(event, queryOverride) {
  if (event) event.preventDefault();

  const query = (queryOverride ?? search).trim();
  if (!query) return;

  window.history.pushState(
  { view: "search", query },
  "",
  `/search?q=${encodeURIComponent(query)}`
);
  setSearch(query);
  setArticle(null);
  setShowSuggestions(false);
  setLoading(true);
  setMessage("");
  setResults([]);
  setAnswer("");

  setSearchHistory((previous) => [
    query,
    ...previous.filter(
      (item) => item.toLowerCase() !== query.toLowerCase()
    ),
  ].slice(0, 10));

  try {
    const stopWords = new Set([
      "what", "why", "when", "where", "who", "whom",
      "which", "how", "is", "are", "was", "were",
      "the", "a", "an", "of", "in", "on", "at",
      "to", "for", "from", "with", "and", "or",
      "does", "do", "did", "can", "could", "would",
      "should", "explain", "tell", "me", "about",
      "please", "भारत", "का", "की", "के", "है",
      "क्या", "क्यों", "कैसे", "में", "और", "से"
    ]);

    const lowerQuery = query.toLowerCase();

    const keywords = lowerQuery
      .replace(/[^\p{L}\p{N}\s]/gu, " ")
      .split(/\s+/)
      .filter(
        (word) => word.length > 1 && !stopWords.has(word)
      );

    const searchTerms = [
      query,
      keywords.join(" ")
    ].filter((term, index, array) =>
      term.trim() && array.indexOf(term) === index
    );

    // Special handling for scientific questions.
    const isSkyQuestion =
      /why.*sky.*blue|sky.*blue.*why/i.test(lowerQuery);

    if (isSkyQuestion) {
      searchTerms.push(
        "Rayleigh scattering",
        "Why is the sky blue Rayleigh scattering",
        "Atmospheric scattering of sunlight"
      );
    }

    if (/college|university|universities/i.test(query)) {
      searchTerms.push(
        "National Institutional Ranking Framework India",
        "top universities and colleges in India"
      );
    }

    const searchResponses = await Promise.all(
      [...new Set(searchTerms)].map(async (term) => {
        const url =
          `https://${wikiLanguage}.wikipedia.org/w/api.php?` +
          `action=query&list=search&srsearch=${encodeURIComponent(term)}` +
          `&srlimit=10&format=json&origin=*`;

        const response = await fetch(url);
        if (!response.ok) throw new Error("Search failed");

        const data = await response.json();
        return data.query?.search || [];
      })
    );

    const uniqueItems = [
      ...new Map(
        searchResponses.flat().map((item) => [item.pageid, item])
      ).values(),
    ];

    if (uniqueItems.length === 0) {
      setMessage(
        hindi
          ? "कोई परिणाम नहीं मिला। कृपया दूसरा शब्द खोजें।"
          : "No results found. Try another search."
      );
      return;
    }

    const detailedResults = await Promise.all(
      uniqueItems.slice(0, 15).map(async (item) => {
        try {
          const detailUrl =
            `https://${wikiLanguage}.wikipedia.org/w/api.php?` +
            `action=query&prop=extracts|pageimages&explaintext=1` +
            `&exchars=4000&piprop=thumbnail&pithumbsize=500` +
            `&pageids=${item.pageid}&format=json&origin=*`;

          const detailResponse = await fetch(detailUrl);
          if (!detailResponse.ok) throw new Error("Details failed");

          const detailData = await detailResponse.json();
          const page = detailData.query?.pages?.[item.pageid];

          return {
            pageid: item.pageid,
            title: page?.title || item.title,
            description:
              page?.extract ||
              item.snippet?.replace(/<[^>]*>/g, "") ||
              "",
            image: page?.thumbnail?.source || null,
            source:
              `https://${wikiLanguage}.wikipedia.org/?curid=${item.pageid}`,
          };
        } catch {
          return {
            pageid: item.pageid,
            title: item.title,
            description: item.snippet?.replace(/<[^>]*>/g, "") || "",
            image: null,
            source:
              `https://${wikiLanguage}.wikipedia.org/?curid=${item.pageid}`,
          };
        }
      })
    );

    // Rank results using topic relevance.
    function relevanceScore(item) {
      const title = item.title.toLowerCase();
      const description = item.description.toLowerCase();

      let score = 0;

      keywords.forEach((word) => {
        if (title.includes(word)) score += 5;
        if (description.includes(word)) score += 2;
      });

      if (title === lowerQuery) score += 15;

      if (isSkyQuestion) {
        if (title.includes("rayleigh scattering")) score += 40;
        if (title.includes("atmospheric scattering")) score += 20;
        if (description.includes("shorter wavelengths")) score += 8;
        if (description.includes("blue light")) score += 5;

        if (title === "sky blue") score -= 25;
      }

      return score;
    }

    const rankedResults = [...detailedResults].sort(
      (a, b) => relevanceScore(b) - relevanceScore(a)
    );

    setResults(rankedResults);

    // Choose the most relevant article for Quick Overview.
    const bestResult = rankedResults.find(
      (item) => item.description.trim().length > 0
    );

    if (bestResult) {
      const cleanText = bestResult.description
        .replace(/\s+/g, " ")
        .trim();

      const sentences = cleanText.match(/[^.!?।]+[.!?।]?/g) || [];

      const scoredSentences = sentences
        .map((sentence, index) => {
          const lower = sentence.toLowerCase();
          let score = 0;

          keywords.forEach((word) => {
            if (lower.includes(word)) score += 2;
          });

          if (index === 0) score += 1;

          if (/references|external links|bibliography|isbn|doi|coordinates/i.test(sentence)) {
            score -= 10;
          }

          if (isSkyQuestion) {
            if (lower.includes("rayleigh scattering")) score += 10;
            if (lower.includes("shorter wavelengths")) score += 8;
            if (lower.includes("blue light")) score += 5;
            if (lower.includes("atmosphere")) score += 3;
          }

          return {
            sentence: sentence.trim(),
            score,
            index,
          };
        })
        .filter((item) => item.sentence.length > 35)
        .sort((a, b) => b.score - a.score || a.index - b.index)
        .slice(0, 3)
        .sort((a, b) => a.index - b.index);

      const overview = scoredSentences
        .map((item) => item.sentence)
        .join(" ");

      setAnswer(
        overview ||
        sentences.slice(0, 3).join(" ").trim() ||
        cleanText.slice(0, 700)
      );
    }

  } catch (error) {
    setMessage(
      hindi
        ? "खोज में समस्या आई। अपना इंटरनेट कनेक्शन जाँचें।"
        : "Something went wrong. Please check your internet connection."
    );
  } finally {
    setLoading(false);
  }
}

  async function openArticle(item) {
    setLoading(true);
    setMessage("");
    setShowSuggestions(false);

    try {
      const url =
        `https://${wikiLanguage}.wikipedia.org/w/api.php?` +
        `action=query&prop=extracts|pageimages&explaintext=1` +
        `&piprop=original|thumbnail&pithumbsize=900&pageids=${item.pageid}` +
        `&format=json&origin=*`;

      const response = await fetch(url);
      const data = await response.json();
      const page = data.query?.pages?.[item.pageid];

      setArticle({
        ...item,
        title: page?.title || item.title,
        description: page?.extract || item.description,
        image:
          page?.original?.source ||
          page?.thumbnail?.source ||
          item.image,
      });
      window.history.pushState(
  { view: "article", pageid: item.pageid },
  "",
  `/article/${item.pageid}`
);

      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch {
      setMessage(
        hindi
          ? "लेख खोलने में समस्या आई।"
          : "Unable to open this article. Please try again."
      );
    } finally {
      setLoading(false);
    }
  }

  function chooseSuggestion(item) {
    setSearch(item.title);
    setShowSuggestions(false);
    handleSearch(null, item.title);
  }

  function chooseCategory(category) {
    handleSearch(null, hindi ? category.hi : category.en);
  }

  function clearHistory() {
    setSearchHistory([]);
    localStorage.removeItem("gracognitia-search-history");
  }

  function changeLanguage(language) {
    setSelectedLanguage(language);
    localStorage.setItem("gracognitia-language", language);
  }

  if (!selectedLanguage) {
    return (
      <main className="language-screen">
        <div className="language-card">
          <div className="brand-symbol">G</div>
          <h1>GRACOGNITIA</h1>
          <p className="brand-tagline">A Grand World of Knowledge</p>
          <div className="gold-line"></div>
          <h2>Choose Your Language</h2>
          <p>ज्ञान की दुनिया में अपनी भाषा चुनें।</p>

          <button
            className="language-button"
            onClick={() => changeLanguage("en")}
          >
            English
          </button>
          <button
            className="language-button"
            onClick={() => changeLanguage("hi")}
          >
            हिन्दी
          </button>
        </div>
      </main>
    );
  }

  return (
    <div className="app">
      <header className="navbar">
        <button
          className="brand"
          onClick={() => {
            setArticle(null);
            setResults([]);
            setMessage("");
            setSearch("");
            window.scrollTo({ top: 0, behavior: "smooth" });
          }}
        >
          <span className="brand-mark">G</span>
          <span>GRACOGNITIA</span>
        </button>

        <nav>
          <button
            onClick={() => {
              setArticle(null);
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
          >
            {hindi ? "होम" : "Home"}
          </button>
          <button
            onClick={() =>
              document
                .getElementById("explore")
                ?.scrollIntoView({ behavior: "smooth" })
            }
          >
            {hindi ? "अन्वेषण" : "Explore"}
          </button>
          <select
            value={selectedLanguage}
            onChange={(e) => changeLanguage(e.target.value)}
            aria-label="Select language"
          >
            <option value="en">English</option>
            <option value="hi">हिन्दी</option>
          </select>
        </nav>
      </header>

      {article ? (
        <main className="article-page">
          <button
            className="back-button"
            onClick={() => setArticle(null)}
          >
            ← {hindi ? "परिणामों पर वापस जाएँ" : "Back to results"}
          </button>

          <article className="article-content">
            <p className="eyebrow">
              {hindi ? "ज्ञानकोश लेख" : "ENCYCLOPEDIA ARTICLE"}
            </p>
            <h1>{article.title}</h1>

            {article.image && (
              <img
                className="article-image"
                src={article.image}
                alt={article.title}
              />
            )}

            <p className="article-description">
              {article.description ||
                (hindi ? "विवरण उपलब्ध नहीं है।" : "No description available.")}
            </p>

            <a
              className="source-link"
              href={article.source}
              target="_blank"
              rel="noreferrer"
            >
              {hindi ? "मूल स्रोत देखें ↗" : "View original source ↗"}
            </a>
            <p className="source-disclaimer">
              {hindi
                ? "यह लेख विकिपीडिया से प्राप्त जानकारी पर आधारित है।"
                : "This article is based on information retrieved from Wikipedia. Please visit the original source for the complete article."}
            </p>
          </article>
        </main>
      ) : (
        <>
          <main>
            <section className="hero">
              <div className="hero-content">
                <p className="eyebrow">
                  {hindi ? "ज्ञान की नई दुनिया" : "THE WORLD OF KNOWLEDGE"}
                </p>
                <h1>
                  {hindi ? (
                    <>ज्ञान की दुनिया,<br />एक नया दृष्टिकोण।</>
                  ) : (
                    <>Explore the World.<br /><span>Understand Everything.</span></>
                  )}
                </h1>
                <p className="hero-description">
                  {hindi
                    ? "विज्ञान से इतिहास तक, विचारों से खोजों तक — ज्ञान की विशाल दुनिया का अन्वेषण करें।"
                    : "From science to history, ideas to discoveries — explore a grand world of knowledge."}
                </p>

                <form
                  className="search-box"
                  onSubmit={(e) => handleSearch(e)}
                >
                  <input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    onFocus={() => {
                      if (suggestions.length > 0) setShowSuggestions(true);
                    }}
                    placeholder={
                      hindi
                        ? "कुछ भी खोजें..."
                        : "What would you like to discover?"
                    }
                  />
                  <button type="submit" disabled={loading}>
                    {loading
                      ? (hindi ? "खोज रहे हैं..." : "Searching...")
                      : (hindi ? "खोजें" : "Search")}
                  </button>
                </form>

                {showSuggestions && suggestions.length > 0 && (
                  <div className="suggestions-dropdown">
                    {suggestions.map((item, index) => (
                      <button
                        type="button"
                        className="suggestion-item"
                        key={`${item.source}-${item.title}-${index}`}
                        onClick={() => chooseSuggestion(item)}
                      >
                        <span>{item.title}</span>
                        <small>{item.source}</small>
                      </button>
                    ))}
                  </div>
                )}

                <p className="search-note">
                  {hindi
                    ? "एक खोज। ज्ञान की अनंत संभावनाएँ।"
                    : "One search. Endless possibilities of knowledge."}
                </p>
              </div>
            </section>

            {searchHistory.length > 0 && (
              <section className="history-section">
                <div className="section-heading">
                  <div>
                    <p className="eyebrow">
                      {hindi ? "आपकी गतिविधि" : "YOUR ACTIVITY"}
                    </p>
                    <h2>{hindi ? "हाल की खोजें" : "Recent Searches"}</h2>
                  </div>
                  <button className="clear-button" onClick={clearHistory}>
                    {hindi ? "इतिहास मिटाएँ" : "Clear history"}
                  </button>
                </div>
                <div className="history-list">
                  {searchHistory.map((item, index) => (
                    <button
                      key={`${item}-${index}`}
                      onClick={() => handleSearch(null, item)}
                    >
                      <span>↗</span> {item}
                    </button>
                  ))}
                </div>
              </section>
            )}

            {(loading || message || results.length > 0) && (
             <section className="results-section" id="search-results">
                <p className="eyebrow">
                  {hindi ? "खोज परिणाम" : "SEARCH RESULTS"}
                </p>
                <h2>{hindi ? "आपकी खोज" : "Discover your results"}</h2>

                {loading && (
                  <p className="status-message">
                    {hindi ? "जानकारी खोजी जा रही है..." : "Finding information..."}
                  </p>
                )}
                {message && <p className="status-message">{message}</p>}

{answer && (
  <div className="answer-box">
    <h3>{hindi ? "त्वरित जानकारी" : "Quick Overview"}</h3>
    <p>{answer}</p>
  </div>
)}

                <div className="results-grid">
                  {results.map((item) => (
                    <article className="result-card" key={item.pageid}>
                      {item.image && (
                        <img
                          src={item.image}
                          alt={item.title}
                          className="result-image"
                        />
                      )}
                      <div className="result-card-body">
                        <h3>{item.title}</h3>
                        <p>{item.description || (hindi ? "विवरण उपलब्ध नहीं है।" : "Description unavailable.")}</p>
                        <button
                          className="read-button"
                          onClick={() => openArticle(item)}
                        >
                          {hindi ? "Gracognitia पर पढ़ें →" : "Read on Gracognitia →"}
                        </button>
                        <a
                          className="source-link"
                          href={item.source}
                          target="_blank"
                          rel="noreferrer"
                        >
                          {hindi ? "मूल स्रोत ↗" : "Original source ↗"}
                        </a>
                      </div>
                    </article>
                  ))}
                </div>
              </section>
            )}

            <section className="explore-section" id="explore">
              <div className="section-heading">
                <div>
                  <p className="eyebrow">
                    {hindi ? "ज्ञान के क्षेत्र" : "DISCOVER SOMETHING NEW"}
                  </p>
                  <h2>{hindi ? "विषयों का अन्वेषण करें" : "Explore Categories"}</h2>
                </div>
                <p className="section-subtitle">
                  {hindi
                    ? "अपनी जिज्ञासा को आगे बढ़ाएँ।"
                    : "Follow your curiosity across the universe of knowledge."}
                </p>
              </div>

              <div className="category-grid">
                {categories.map((category) => (
                  <button
                    className="category-card"
                    key={category.en}
                    onClick={() => chooseCategory(category)}
                  >
                    <span className="category-icon">{category.icon}</span>
                    <span className="category-name">
                      {hindi ? category.hi : category.en}
                    </span>
                    <span className="category-arrow">↗</span>
                  </button>
                ))}
              </div>
            </section>

            <section className="mission-section">
              <p className="eyebrow">
                {hindi ? "हमारा उद्देश्य" : "OUR VISION"}
              </p>
              <h2>
                {hindi
                  ? "ज्ञान सभी के लिए।"
                  : "Knowledge without boundaries."}
              </h2>
              <p>
                {hindi
                  ? "Gracognitia का उद्देश्य ज्ञान को सरल, सुलभ और खोजने योग्य बनाना है।"
                  : "Gracognitia aims to make knowledge easier to discover, understand and explore."}
              </p>
            </section>
          </main>

          <footer className="footer">
            <div className="footer-brand">
              <span className="brand-mark">G</span>
              <span>GRACOGNITIA</span>
            </div>
            <p>A Grand World of Knowledge.</p>
            <p className="copyright">
              © {new Date().getFullYear()} Gracognitia. Knowledge for everyone.
            </p>
          </footer>
        </>
      )}
    </div>
  );
}

export default App;
