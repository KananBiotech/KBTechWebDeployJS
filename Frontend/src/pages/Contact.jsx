import PageHeader from "../components/PageHeader.jsx";
import ContactForm from "../components/ContactForm.jsx";
import { useLanguage } from "../context/LanguageContext.jsx";
import { PAGE_TEXT } from "../i18n/pagesTranslations.js";

export default function Contact() {
  const { language } = useLanguage();
  const txt = (PAGE_TEXT[language] || PAGE_TEXT.en).contact;

  return (
    <>
      <PageHeader eyebrow={txt.eyebrow} title={txt.title} accent={txt.accent}>
        {txt.subtitle}
      </PageHeader>
      <section className="bg-cream py-20 text-ink md:py-28">
        <div className="mx-auto max-w-7xl px-5 md:px-8">
          <ContactForm />
        </div>
      </section>
    </>
  );
}
