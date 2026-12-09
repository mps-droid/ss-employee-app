import type { ImageSourcePropType } from 'react-native';

// Trimmed, transparent versions of the master logo (src/assets/LogoSanitation.jpg).
const images: Record<'logo' | 'logoMark' | 'aboutTeam', ImageSourcePropType> = {
  logo: require('./logo.png'),
  logoMark: require('./logo-mark.png'),
  aboutTeam: require('./about-team.webp'),
};

export default images;
