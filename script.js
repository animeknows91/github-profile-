const form = document.getElementById("github-form");
const result = document.getElementById("result");
const loading = document.getElementById("loading");

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  const url = document.getElementById("github-url").value.trim();

  if (!url) {
    result.innerHTML = `<p>Please enter a valid GitHub URL.</p>`;
    return;
  }

  const username = extractUsername(url);
  if (!username) {
    result.innerHTML = `<p>Invalid GitHub URL.</p>`;
    return;
  }

  result.innerHTML = "";
  loading.style.display = "block";

  try {
    const profileData = await fetchGitHubProfile(username);
    const summary = summarizeProfile(profileData);
    const qa = await fetchGeminiQA(summary);

    loading.style.display = "none";

    const qaHtml = renderQA(qa);

    result.innerHTML = `
      <h2>GitHub Summary for <a href="${url}" target="_blank">@${username}</a></h2>
      <pre>${summary}</pre>
      <h3>Generated 10 Questions & Answers</h3>
      <div class="qa-container">
        ${qaHtml}
      </div>
    `;
  } catch (err) {
    loading.style.display = "none";
    result.innerHTML = `<p>Error: ${err.message}</p>`;
  }
});

// extract username from GitHub URL
function extractUsername(url) {
  try {
    const u = new URL(url);
    return u.pathname.split("/")[1];
  } catch {
    return null;
  }
}

// fetch user + repos
async function fetchGitHubProfile(username) {
  const [profileRes, reposRes] = await Promise.all([
    fetch(`https://api.github.com/users/${username}`),
    fetch(`https://api.github.com/users/${username}/repos?per_page=100`),
  ]);

  if (!profileRes.ok) throw new Error("GitHub user not found.");
  if (!reposRes.ok) throw new Error("Could not fetch repositories.");

  const profile = await profileRes.json();
  const repos = await reposRes.json();

  return { profile, repos };
}

// build a readable summary
function summarizeProfile({ profile, repos }) {
  let summary = `Name: ${profile.name || profile.login}\n`;
  summary += `Bio: ${profile.bio || "N/A"}\n`;
  summary += `Public Repos: ${profile.public_repos}\n`;
  summary += `Followers: ${profile.followers}\n`;
  summary += `Following: ${profile.following}\n\n`;
  summary += `Top Repositories:\n`;

  const topRepos = repos
    .sort((a, b) => b.stargazers_count - a.stargazers_count)
    .slice(0, 5);

  for (const repo of topRepos) {
    summary += `- ${repo.name}: ${repo.stargazers_count}⭐ | ${repo.language || "Unknown"}\n`;
  }

  return summary;
}

// call Gemini to generate **10 Q&A**
async function fetchGeminiQA(summary) {
  const apiKey = "AIzaSyDs_sxbVZ5KQG_VmiQ_sPukDWEVE9CmoqI"; // Replace with your Gemini API key
  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${apiKey}`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        contents: [
          {
            role: "user",
            parts: [
              {
                text: `Here is a GitHub profile summary:\n\n${summary}\n\nGenerate 10 insightful and technical interview questions about their work and also answer them as if they were responding. Format clearly with each question starting with its number (e.g., 1. …) and answer immediately after.`
              }
            ]
          }
        ]
      })
    }
  );

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Gemini API Error: ${errText}`);
  }

  const data = await response.json();

  const text = data.candidates?.[0]?.content?.parts?.[0]?.text;

  if (!text) {
    throw new Error("No response from Gemini.");
  }

  return text.trim();
}

// render Q&A nicely
function renderQA(qaText) {
  const qaArray = qaText.split(/\n(?=\d+\.)/); // split at lines starting with number
  return qaArray
    .map(item => `<div class="qa-card">${item.trim()}</div>`)
    .join("");
}
