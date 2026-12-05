import classes from './CardText.module.scss';

type CardTextProps = {
  paragraphs: string[];
};

/** A card's text under its select. Renders nothing when the card has no text. */
export function CardText({ paragraphs }: CardTextProps) {
  if (paragraphs.length === 0) {
    return null;
  }

  return (
    <div className={classes.cardText}>
      {paragraphs.map((paragraph) => (
        <p className={classes.cardTextParagraph} key={paragraph}>
          {paragraph}
        </p>
      ))}
    </div>
  );
}
