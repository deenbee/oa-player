export interface SkinElement {
  id: string;
  type: string;
  x: number;
  y: number;
  width: number;
  height: number;
  visible: boolean;
  opacity: number;
  // Generic properties
  properties: Record<string, any>;
}

export interface AimpSkin {
  name: string;
  author: string;
  version: string;
  mainLayout: {
    width: number;
    height: number;
    elements: SkinElement[];
  };
}
