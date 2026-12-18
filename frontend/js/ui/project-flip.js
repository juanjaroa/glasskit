// Two-faced project cards (.project[data-featured], layout.css): "Ver más"
// turns the card to its back (stack, code, changelog), "Volver" turns it
// back. The face that isn't showing is inert, so Tab and screen readers never
// reach its links; focus follows to the button of the new face.
// Without JS the front stays (the back is inert in the HTML).

document.addEventListener("click", (event) => {
  const button = event.target.closest(".project__flip");
  const card = button?.closest(".project[data-featured]");
  if (!card) return;

  const flipped = !card.hasAttribute("data-flipped");
  const front = card.querySelector(".project__face--front");
  const back = card.querySelector(".project__face--back");

  card.toggleAttribute("data-flipped", flipped);
  front.inert = flipped;
  back.inert = !flipped;
  card.querySelectorAll(".project__flip").forEach((b) => b.setAttribute("aria-expanded", String(flipped)));
  (flipped ? back : front).querySelector(".project__flip").focus({ preventScroll: true });
});
