// Include this revision in cache keys so new rules apply to previously submitted photos.
export const tryOnPromptVersion = '2';

export const footwearOnly = 'Change only the footwear and its contact shadows. Take socks, stockings, tights, and other legwear only from the source portrait, keeping any present there exactly as shown. Never add socks, stockings, tights, or fabric to bare feet or ankles, even if they appear in the product reference. Where the new clogs expose the wearer’s feet through open toes, straps, or cutouts, show natural bare skin unless the source portrait already shows legwear there. Use the reference only for the clogs.';

const priorityInstructions = {
  details: 'Pay extra attention to the reference strap shape, stitching, wood grain, and the outline and cutouts of the soles. Preserve the real materials and colors.',
  fit: 'Pay extra attention to how the clogs fit both feet. Align the soles and straps to each foot’s angle and size without moving or reshaping the feet.',
  shadows: 'Pay extra attention to the contact shadows directly underneath the soles. Match their direction and softness to the original lighting without relighting the rest of the image.',
};

export function tryOnPriorityInstructions(priorities) {
  return priorities.map(priority => priorityInstructions[priority]).join(' ');
}
