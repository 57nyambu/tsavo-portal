export function PrivacyNoticeText({ email, headingLevel = 3 }: { email: string; headingLevel?: 3 | 4 }) {
  const Heading = headingLevel === 3 ? 'h3' : 'h4';
  return (
    <>
      <div>
        <Heading>How we use your information</Heading>
        <p>
          TSAVO Foundation collects the information in this application to assess the applicant’s eligibility and need for the
          Ignite Scholarship, to verify it with schools and local leaders, and to contact you about the application. Because
          applicants are children, a parent or guardian must give consent. Answers and documents are stored securely on servers
          controlled by TSAVO Foundation and are seen only by its staff and the vetting committee. We do not sell your
          information or share it for marketing, and we keep it only as long as the selection process and the law require. To
          see, correct or delete your information, write to {email}. (Kenya Data Protection Act, 2019)
        </p>
      </div>
      <div lang="sw">
        <Heading>Jinsi tunavyotumia taarifa zako</Heading>
        <p>
          TSAVO Foundation inakusanya taarifa zilizo kwenye ombi hili ili kutathmini ustahiki na mahitaji ya mwombaji kwa
          Ufadhili wa Masomo wa Ignite, kuzihakiki kupitia shule na viongozi wa eneo, na kuwasiliana nawe kuhusu ombi hili. Kwa
          kuwa waombaji ni watoto, mzazi au mlezi lazima atoe idhini. Taarifa na nyaraka zinahifadhiwa kwa usalama na zinaonekana
          tu na wafanyakazi na kamati ya uteuzi. Hatuuzi wala kushiriki taarifa zako kwa ajili ya matangazo, na tunazihifadhi
          kwa muda unaohitajika na mchakato wa uteuzi na sheria. Ili kuona, kusahihisha au kufuta taarifa zako, andika kwa{' '}
          {email}. (Sheria ya Ulinzi wa Data, 2019)
        </p>
      </div>
    </>
  );
}
