import type { ImageSourcePropType } from 'react-native';

export const BANKS = [
  { id: 'Capitec', name: 'Capitec', logo: require('../assets/banks/capitec.png') as ImageSourcePropType },
  { id: 'Nedbank', name: 'Nedbank', logo: require('../assets/banks/nedbank.png') as ImageSourcePropType },
  { id: 'FNB', name: 'FNB', logo: require('../assets/banks/fnb.png') as ImageSourcePropType },
  { id: 'Absa', name: 'Absa', logo: require('../assets/banks/absa.png') as ImageSourcePropType },
  { id: 'Standard Bank', name: 'Standard Bank', logo: require('../assets/banks/standard.png') as ImageSourcePropType },
  { id: 'TymeBank', name: 'TymeBank', logo: require('../assets/banks/tyme.png') as ImageSourcePropType },
  { id: 'African Bank', name: 'African Bank', logo: require('../assets/banks/african.png') as ImageSourcePropType },
  { id: 'Discovery Bank', name: 'Discovery Bank', logo: require('../assets/banks/discovery.png') as ImageSourcePropType },
] as const;

export type BankId = (typeof BANKS)[number]['id'];
