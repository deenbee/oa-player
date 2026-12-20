import React from 'react';
import { AimpSkin, SkinElement } from '../skin-engine/AimpSkin';

interface SkinRendererProps {
  skin: AimpSkin;
}

export const SkinRenderer: React.FC<SkinRendererProps> = ({ skin }) => {
  return (
    <div 
      className="relative overflow-hidden bg-black/40"
      style={{ 
        width: skin.mainLayout.width, 
        height: skin.mainLayout.height 
      }}
    >
      {skin.mainLayout.elements.map((el) => (
        <SkinElementComponent key={el.id} element={el} />
      ))}
    </div>
  );
};

const SkinElementComponent: React.FC<{ element: SkinElement }> = ({ element }) => {
  const style: React.CSSProperties = {
    position: 'absolute',
    left: element.x,
    top: element.y,
    width: element.width,
    height: element.height,
    opacity: element.opacity,
    display: element.visible ? 'block' : 'none',
  };

  switch (element.type) {
    case 'button':
      return (
        <button style={style} className="hover:brightness-125 transition-all">
          {/* In a real AIMP skin, this would be a sub-image from a texture */}
          <div className="w-full h-full border border-white/20 bg-white/5 flex items-center justify-center text-[8px]">
            {element.id}
          </div>
        </button>
      );
    case 'gauge':
      return (
        <div style={style} className="bg-white/10 rounded-full overflow-hidden">
          <div className="h-full bg-orange-500 w-1/3" />
        </div>
      );
    default:
      return (
        <div style={style} className="border border-red-500/20 text-[8px] flex items-center justify-center">
          {element.type}
        </div>
      );
  }
};
