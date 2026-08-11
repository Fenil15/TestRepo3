(function(){
  const form = document.getElementById("login-form");
  const err = document.getElementById("error");
  if(!form) return;
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    err.textContent = "";
    const data = new FormData(form);
    const body = new URLSearchParams(data);
    try {
      const res = await fetch("/auth/login", {
        method: "POST",
        headers: { "Accept": "application/json", "Content-Type": "application/x-www-form-urlencoded" },
        body,
        credentials: "same-origin"
      });
      if(!res.ok){
        const j = await res.json().catch(()=>({error:"Login failed"}));
        err.textContent = j.error || "Login failed";
        return;
      }
      window.location.href = "/admin";
    } catch (e) {
      err.textContent = "Network error";
    }
  });
})();
