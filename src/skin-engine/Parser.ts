import { AimpSkin, SkinElement } from './AimpSkin';

export class AimpSkinParser {
  private parser: DOMParser;

  constructor() {
    this.parser = new DOMParser();
  }

  public parseProject(xmlString: string): AimpSkin {
    const xmlDoc = this.parser.parseFromString(xmlString, 'text/xml');
    
    // Basic extraction (Simplified for phase 1)
    const skinInfo = xmlDoc.querySelector('SkinInfo');
    const layout = xmlDoc.querySelector('Layout');

    const elements: SkinElement[] = [];
    
    const elementNodes = xmlDoc.querySelectorAll('Element, Control, Button, Gauge');
    elementNodes.forEach((node) => {
      elements.push({
        id: node.getAttribute('id') || Math.random().toString(36).substr(2, 9),
        type: node.tagName.toLowerCase(),
        x: parseInt(node.getAttribute('left') || '0'),
        y: parseInt(node.getAttribute('top') || '0'),
        width: parseInt(node.getAttribute('width') || '0'),
        height: parseInt(node.getAttribute('height') || '0'),
        visible: node.getAttribute('visible') !== '0',
        opacity: parseFloat(node.getAttribute('opacity') || '1'),
        properties: this.getAttributes(node)
      });
    });

    return {
      name: skinInfo?.getAttribute('name') || 'Untitled Skin',
      author: skinInfo?.getAttribute('author') || 'Unknown',
      version: skinInfo?.getAttribute('version') || '1.0',
      mainLayout: {
        width: parseInt(layout?.getAttribute('width') || '800'),
        height: parseInt(layout?.getAttribute('height') || '600'),
        elements
      }
    };
  }

  private getAttributes(node: Element): Record<string, string> {
    const attrs: Record<string, string> = {};
    for (let i = 0; i < node.attributes.length; i++) {
      const attr = node.attributes[i];
      attrs[attr.name] = attr.value;
    }
    return attrs;
  }
}
